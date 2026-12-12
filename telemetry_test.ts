import { parseCsv, readTelemetry, summarize } from "./telemetry.ts";

function assertEqual(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

Deno.test("CSV handles BOM, CRLF, escaped quotes, and quoted newlines", () => {
  assertEqual(
    parseCsv('\uFEFF"channel, one",notes\r\n4,"a ""quote""\ncontinued"\r\n'),
    [
      ["channel, one", "notes"],
      ["4", 'a "quote"\ncontinued'],
    ],
  );
});

Deno.test("telemetry keeps missing samples and counts only readings outside inclusive limits", () => {
  const dataset = readTelemetry(
    "date,pressure\na,1\nb,\nc,2\nd,4\ne,error\nf,3",
  );
  const pressure = dataset.channels.get("pressure")!;
  assertEqual(pressure, [1, null, 2, 4, null, 3]);
  assertEqual(summarize(pressure, 1, 3), {
    min: 1,
    max: 4,
    valid: 4,
    outside: 1,
    missing: 2,
  });
  assertEqual([...dataset.channels.keys()], ["pressure"]);
});

Deno.test("telemetry rejects bad CSV shapes", () => {
  for (const input of ['a,b\n1,"2', "a,a\n1,2", "a,b\n1", "a,b\nx,y"]) {
    let rejected = false;
    try {
      readTelemetry(input);
    } catch {
      rejected = true;
    }
    assertEqual(rejected, true);
  }
});

Deno.test("single-column exports preserve empty samples in CSV row order", () => {
  for (const newline of ["\n", "\r\n"]) {
    const source = ["pressure", "10", "", '""', "12", ""].join(newline);
    const dataset = readTelemetry(source);
    assertEqual(dataset.rows, 4);
    assertEqual(dataset.channels.get("pressure"), [10, null, null, 12]);
  }
});

Deno.test("blank separator lines are ignored in multi-column exports", () => {
  const dataset = readTelemetry("time,pressure\na,10\n\nb,12\n");
  assertEqual(dataset.rows, 2);
  assertEqual(dataset.channels.get("pressure"), [10, 12]);
});
