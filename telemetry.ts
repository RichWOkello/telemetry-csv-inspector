export type Dataset = {
  rows: number;
  channels: Map<string, (number | null)[]>;
};

export function parseCsv(source: string): string[][] {
  const input = source.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let state: "plain" | "quoted" | "closed" = "plain";

  function endField() {
    row.push(field);
    field = "";
    state = "plain";
  }

  function endRow() {
    endField();
    if (row.length > 1 || row[0].trim() || rows[0]?.length === 1) {
      rows.push(row);
    }
    row = [];
  }

  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (state === "quoted") {
      if (char !== '"') field += char;
      else if (input[index + 1] === '"') {
        field += char;
        index++;
      } else state = "closed";
    } else if (char === ",") endField();
    else if (char === "\n" || char === "\r") {
      endRow();
      if (char === "\r" && input[index + 1] === "\n") index++;
    } else if (char === '"' && !field && state === "plain") state = "quoted";
    else if (state === "closed" || char === '"') {
      throw new Error(`Unexpected character in CSV record ${rows.length + 1}.`);
    } else field += char;
  }
  if (state === "quoted") {
    throw new Error("The CSV ends inside a quoted field.");
  }
  if (row.length || field.length || state === "closed") endRow();
  return rows;
}

const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

export function readTelemetry(source: string): Dataset {
  const [header, ...records] = parseCsv(source);
  if (!header || !records.length) {
    throw new Error("Include a header and at least one reading.");
  }
  const names = header.map((name) => name.trim());
  if (names.some((name) => !name) || new Set(names).size !== names.length) {
    throw new Error("Every header must be nonempty and unique.");
  }
  const badRow = records.findIndex((record) => record.length !== names.length);
  if (badRow >= 0) {
    throw new Error(`CSV record ${badRow + 2} has the wrong number of fields.`);
  }

  const channels: Dataset["channels"] = new Map();
  names.forEach((name, index) => {
    const values = records.map((record) => {
      const cell = record[index].trim();
      const number = DECIMAL.test(cell) ? Number(cell) : NaN;
      return Number.isFinite(number) ? number : null;
    });
    if (values.some((value) => value !== null)) channels.set(name, values);
  });
  if (!channels.size) {
    throw new Error("No numeric channels were found in this CSV.");
  }
  return { rows: records.length, channels };
}

export function summarize(
  values: (number | null)[],
  lower: number,
  upper: number,
) {
  let min = Infinity;
  let max = -Infinity;
  let valid = 0;
  let outside = 0;
  for (const value of values) {
    if (value === null) continue;
    valid++;
    min = Math.min(min, value);
    max = Math.max(max, value);
    if (value < lower || value > upper) outside++;
  }
  return { min, max, valid, outside, missing: values.length - valid };
}
