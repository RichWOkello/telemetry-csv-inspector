# Telemetry CSV Inspector

Inspect an exported sensor or SCADA dataset in a browser. Select a numeric channel, plot readings in file order, and enter operating limits to count and highlight excursions. Empty and nonnumeric readings show up as gaps.

## Run locally

With Deno 2 installed, run `deno task build` and open `index.html`. Use **Load sample** to explore a simulated turbine dataset, or select a comma-delimited UTF-8 CSV up to 4 MB. Each column needs a unique name in the first row. The tool supports quoted fields, CRLF, and decimal or scientific notation.

The browser processes the file locally. No server or account is required. Run `deno task test` for the CSV and limit checks.
