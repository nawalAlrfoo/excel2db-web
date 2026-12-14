using System.Data;
using System.Globalization;
using System.IO.Compression;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using ExcelDataReader;

namespace Excel2Db.Web.Client.Core;

public static class WorkbookReader
{
    public const long MaxFileBytes = 25 * 1024 * 1024;
    private const long MaxCells = 2_000_000;
    private const long MaxOdsContentBytes = 100 * 1024 * 1024;
    private static readonly Regex DatePattern = new(@"^\s*\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}(\s.*)?$", RegexOptions.Compiled);
    private static readonly Regex LeadingZeroInteger = new(@"^[+-]?0\d+$", RegexOptions.Compiled);

    public static WorkbookData Read(string name, byte[] bytes)
    {
        if (bytes.Length == 0) throw new InvalidDataException("The selected file is empty.");
        if (bytes.Length > MaxFileBytes) throw new InvalidDataException("Files must be 25 MB or smaller.");

        var extension = Path.GetExtension(name).ToLowerInvariant();
        WorkbookData result = extension switch
        {
            ".csv" or ".tsv" or ".txt" => ReadDelimited(name, bytes),
            ".ods" => ReadOds(bytes),
            ".xlsx" or ".xlsm" or ".xls" => ReadExcel(bytes),
            _ => throw new InvalidDataException("Choose an .xlsx, .xlsm, .xls, .ods, .csv, .tsv, or .txt file.")
        };

        Normalize(result);
        if (result.Tables.Count == 0) throw new InvalidDataException("No non-empty sheets were found in this file.");
        return result;
    }

    private static WorkbookData ReadExcel(byte[] bytes)
    {
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        using var stream = new MemoryStream(bytes, writable: false);
        using var reader = ExcelReaderFactory.CreateReader(stream);
        var book = new WorkbookData();
        do
        {
            var rows = new List<List<object?>>();
            while (reader.Read())
            {
                if ((long)(rows.Count + 1) * reader.FieldCount > MaxCells) throw new InvalidDataException("This workbook has more than 2 million cells. Split it into smaller files and try again.");
                var row = new List<object?>(reader.FieldCount);
                for (var i = 0; i < reader.FieldCount; i++) row.Add(reader.GetValue(i));
                rows.Add(row);
            }
            AddSheet(book, reader.Name, rows);
        } while (reader.NextResult());
        return book;
    }

    private static WorkbookData ReadDelimited(string name, byte[] bytes)
    {
        var text = DecodeText(bytes);
        var delimiter = Path.GetExtension(name).Equals(".tsv", StringComparison.OrdinalIgnoreCase)
            ? '\t' : DetectDelimiter(text);
        return new WorkbookData { Tables = { ReadDelimitedTable(Path.GetFileNameWithoutExtension(name), text, delimiter) } };
    }

    private static string DecodeText(byte[] bytes)
    {
        try { return new UTF8Encoding(false, true).GetString(bytes).TrimStart('\uFEFF'); }
        catch (DecoderFallbackException)
        {
            Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
            try { return Encoding.GetEncoding(1256).GetString(bytes); }
            catch { return Encoding.Latin1.GetString(bytes); }
        }
    }

    private static char DetectDelimiter(string text)
    {
        var first = text.Split(new[] { "\r\n", "\n", "\r" }, StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? "";
        return new[] { ',', ';', '\t', '|' }.Select(c => (Delimiter: c, Count: first.Count(x => x == c)))
            .OrderByDescending(x => x.Count).First().Delimiter;
    }

    private static WorkbookTable ReadDelimitedTable(string name, string text, char delimiter)
    {
        var records = ParseDelimited(text, delimiter);
        if (records.Sum(r => (long)r.Count) > MaxCells) throw new InvalidDataException("This file has more than 2 million cells. Split it into smaller files and try again.");
        var rows = records.Select(x => x.Cast<object?>().ToList()).ToList();
        return MakeTable(name, rows);
    }

    private static List<List<string>> ParseDelimited(string text, char delimiter)
    {
        var records = new List<List<string>>();
        var record = new List<string>(); var cell = new StringBuilder(); var quoted = false;
        for (var i = 0; i < text.Length; i++)
        {
            var c = text[i];
            if (quoted)
            {
                if (c == '"' && i + 1 < text.Length && text[i + 1] == '"') { cell.Append('"'); i++; }
                else if (c == '"') quoted = false;
                else cell.Append(c);
            }
            else if (c == '"' && cell.Length == 0) quoted = true;
            else if (c == delimiter) { record.Add(cell.ToString()); cell.Clear(); }
            else if (c is '\r' or '\n')
            {
                if (c == '\r' && i + 1 < text.Length && text[i + 1] == '\n') i++;
                record.Add(cell.ToString()); cell.Clear(); records.Add(record); record = [];
            }
            else cell.Append(c);
        }
        if (cell.Length > 0 || record.Count > 0) { record.Add(cell.ToString()); records.Add(record); }
        return records;
    }

    private static WorkbookData ReadOds(byte[] bytes)
    {
        using var stream = new MemoryStream(bytes, writable: false);
        using var zip = new ZipArchive(stream, ZipArchiveMode.Read);
        var entry = zip.GetEntry("content.xml") ?? throw new InvalidDataException("This ODS file has no spreadsheet content.");
        if (entry.Length > MaxOdsContentBytes) throw new InvalidDataException("The expanded ODS content is too large to process safely.");
        using var content = entry.Open();
        var doc = XDocument.Load(content);
        XNamespace tableNs = "urn:oasis:names:tc:opendocument:xmlns:table:1.0";
        XNamespace officeNs = "urn:oasis:names:tc:opendocument:xmlns:office:1.0";
        XNamespace textNs = "urn:oasis:names:tc:opendocument:xmlns:text:1.0";
        var book = new WorkbookData();
        foreach (var sheet in doc.Descendants(tableNs + "table"))
        {
            var rows = new List<List<object?>>();
            foreach (var row in sheet.Elements(tableNs + "table-row"))
            {
                var values = new List<object?>();
                foreach (var cell in row.Elements().Where(x => x.Name == tableNs + "table-cell" || x.Name == tableNs + "covered-table-cell"))
                {
                    var valueType = (string?)cell.Attribute(officeNs + "value-type");
                    var raw = (string?)cell.Attribute(officeNs + "value") ?? string.Join(" ", cell.Descendants(textNs + "p").Select(x => x.Value));
                    object? value = valueType switch
                    {
                        "float" or "currency" or "percentage" when decimal.TryParse(raw, NumberStyles.Any, CultureInfo.InvariantCulture, out var n) => n,
                        "boolean" => raw.Equals("true", StringComparison.OrdinalIgnoreCase),
                        "date" when DateTime.TryParse(raw, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) => d,
                        _ => string.IsNullOrWhiteSpace(raw) ? null : raw
                    };
                    var repeat = int.TryParse((string?)cell.Attribute(tableNs + "number-columns-repeated"), out var r) ? Math.Clamp(r, 1, 1000) : 1;
                    for (var i = 0; i < repeat; i++) values.Add(value);
                }
                if ((long)(rows.Count + 1) * values.Count > MaxCells) throw new InvalidDataException("This workbook has more than 2 million cells. Split it into smaller files and try again.");
                if (values.Count > 0 && rows.Count < 250_000) rows.Add(values);
            }
            AddSheet(book, (string?)sheet.Attribute(tableNs + "name") ?? "", rows);
        }
        return book;
    }

    private static void AddSheet(WorkbookData book, string name, List<List<object?>> rows)
    {
        if (rows.Count == 0) return;
        var table = MakeTable(name, rows);
        if (table.Rows.Count > 0 || table.Columns.Count > 0) book.Tables.Add(table);
    }

    private static WorkbookTable MakeTable(string name, List<List<object?>> source)
    {
        source = source.Where(row => row.Any(v => !IsMissing(v))).ToList();
        if (source.Count == 0) return new WorkbookTable(name, [], []);
        var width = source.Max(r => r.Count);
        var header = source[0];
        var columns = Enumerable.Range(0, width).Select(i => CleanName(i < header.Count ? Convert.ToString(header[i], CultureInfo.InvariantCulture) ?? string.Empty : string.Empty, $"column_{i + 1}")).ToList();
        columns = Unique(columns);
        var data = source.Skip(1).Select(row => Enumerable.Range(0, width).Select(i => i < row.Count ? Coerce(row[i]) : null).ToList()).ToList();
        data = data.Where(r => r.Any(v => !IsMissing(v))).ToList();
        var keep = Enumerable.Range(0, width).Where(i => data.Any(r => !IsMissing(r[i]))).ToList();
        columns = keep.Select(i => columns[i]).ToList();
        data = data.Select(r => keep.Select(i => r[i]).ToList()).ToList();
        InferColumnTypes(columns, data);
        return new WorkbookTable(CleanName(name, "table_1"), columns, data);
    }

    private static void Normalize(WorkbookData book)
    {
        var names = new HashSet<string>(StringComparer.Ordinal);
        foreach (var table in book.Tables)
        {
            var baseName = CleanName(table.Name, "table"); var name = baseName; var n = 2;
            while (!names.Add(name)) name = $"{baseName}_{n++}";
            table.Name = name;
        }
    }

    public static string CleanName(string value, string fallback)
    {
        var normalized = Regex.Replace(value.Trim().ToLowerInvariant(), @"[^\w]+", "_").Trim('_');
        return normalized.Length == 0 ? fallback : normalized;
    }

    private static List<string> Unique(List<string> values)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal); var result = new List<string>();
        foreach (var value in values)
        {
            var candidate = value; var suffix = 2;
            while (!seen.Add(candidate)) candidate = $"{value}_{suffix++}";
            result.Add(candidate);
        }
        return result;
    }

    private static bool IsMissing(object? value) => value is null || value is string s && string.IsNullOrWhiteSpace(s);
    private static object? Coerce(object? value)
    {
        if (value is string s)
        {
            // Numeric-looking identifiers such as postal codes often rely on leading zeroes.
            if (LeadingZeroInteger.IsMatch(s.Trim())) return s;
            if (decimal.TryParse(s, NumberStyles.Number, CultureInfo.InvariantCulture, out var number)) return number;
            if (TryParseDate(s, out var date)) return date;
        }
        return value;
    }

    private static void InferColumnTypes(List<string> columns, List<List<object?>> rows)
    {
        for (var i = 0; i < columns.Count; i++)
        {
            var values = rows.Select(r => r[i]).Where(v => !IsMissing(v)).ToList();
            var text = values.OfType<string>().ToList();
            if (values.Count > 0 && text.Count == values.Count && text.All(v => TryParseDate(v, out _)))
                foreach (var row in rows) if (row[i] is string s && TryParseDate(s, out var date)) row[i] = date;
        }
    }

    private static bool TryParseDate(string value, out DateTime date)
    {
        date = default;
        if (!DatePattern.IsMatch(value)) return false;
        var formats = new[] { "yyyy-M-d", "yyyy/MM/dd", "yyyy/M/d", "yyyy.MM.dd", "d/M/yyyy", "dd/MM/yyyy", "d-M-yyyy", "dd-MM-yyyy", "d.M.yyyy", "dd.MM.yyyy", "d/M/yy", "d-M-yy", "d/M/yyyy H:mm", "d/M/yyyy H:mm:ss", "yyyy-MM-dd H:mm", "yyyy-MM-dd H:mm:ss" };
        return DateTime.TryParseExact(value.Trim(), formats, CultureInfo.InvariantCulture, DateTimeStyles.None, out date);
    }
}
