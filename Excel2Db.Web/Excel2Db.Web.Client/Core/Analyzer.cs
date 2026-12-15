using System.Globalization;
using System.Text.RegularExpressions;

namespace Excel2Db.Web.Client.Core;

public static class Analyzer
{
    private static readonly Regex SafeType = new(@"^(?:BOOLEAN|BIT|INTEGER|INT|BIGINT|SMALLINT|REAL|FLOAT|DOUBLE|DATE|DATETIME|DATETIME2|TIMESTAMP|TEXT|CLOB|NCLOB|VARCHAR\(\d{1,5}\)|NVARCHAR\(\d{1,5}\)|VARCHAR2\(\d{1,5}\)|NVARCHAR2\(\d{1,5}\)|DECIMAL\(\d{1,3},\s*\d{1,3}\)|NUMERIC\(\d{1,3},\s*\d{1,3}\))$", RegexOptions.IgnoreCase | RegexOptions.Compiled);

    public static SchemaPlan BuildPlan(WorkbookData data)
    {
        var keys = data.Tables.ToDictionary(t => t.Name, t => FindPrimaryKey(t), StringComparer.Ordinal);
        var relationships = new List<Relationship>();
        foreach (var table in data.Tables)
        foreach (var column in table.Columns)
        {
            if (keys[table.Name].Count == 1 && keys[table.Name][0] == column) continue;
            if (!column.EndsWith("_id", StringComparison.Ordinal)) continue;
            var columnIndex = table.Columns.IndexOf(column);
            var values = table.Rows.Select(r => r[columnIndex]).Where(v => v is not null).ToList();
            if (values.Count == 0) continue;
            var matches = new List<(bool NameMatch, string Table, string Column)>();
            foreach (var target in data.Tables)
            {
                if (target.Name == table.Name || keys[target.Name].Count != 1) continue;
                var key = keys[target.Name][0]; var keyIndex = target.Columns.IndexOf(key);
                if (keyIndex < 0) continue;
                var keyValues = KeySet(target.Rows.Select(r => r[keyIndex]));
                if (values.All(v => keyValues.Contains(ValueKey(v))))
                    matches.Add((NameMatches(column, target.Name), target.Name, key));
            }
            var match = matches.OrderByDescending(x => x.NameMatch).ThenByDescending(x => x.Table, StringComparer.Ordinal).FirstOrDefault();
            if (match.Table is not null)
                relationships.Add(new Relationship { Table = table.Name, Column = column, References = $"{match.Table}.{match.Column}", Kind = values.Distinct().Count() == values.Count ? "one-to-one" : "one-to-many" });
        }

        foreach (var table in data.Tables.Where(t => keys[t.Name].Count == 0))
        {
            var foreignColumns = relationships.Where(r => r.Table == table.Name).Select(r => r.Column).ToList();
            if (foreignColumns.Count < 2) continue;
            var indexes = foreignColumns.Select(c => table.Columns.IndexOf(c)).ToArray();
            var allPresent = table.Rows.All(r => indexes.All(i => r[i] is not null));
            var unique = table.Rows.Select(r => Signature(indexes.Select(i => r[i]))).Distinct(StringComparer.Ordinal).Count() == table.Rows.Count;
            if (allPresent && unique) keys[table.Name] = foreignColumns;
        }

        var plan = new SchemaPlan();
        foreach (var table in data.Tables)
        {
            plan.Tables[table.Name] = new TablePlan { PrimaryKey = keys[table.Name], Columns = table.Columns.ToDictionary(c => c, c => GuessType(table, c), StringComparer.Ordinal) };
        }
        plan.Relationships = relationships;
        return plan;
    }

    public static List<string> Check(WorkbookData data, SchemaPlan plan)
    {
        var problems = new List<string>();
        foreach (var (name, info) in plan.Tables)
        {
            var table = data.Tables.FirstOrDefault(t => t.Name == name);
            if (table is null) { problems.Add($"table '{name}' is not in the file"); continue; }
            foreach (var key in info.PrimaryKey)
                if (!table.Columns.Contains(key)) problems.Add($"{name}: primary key column '{key}' does not exist");
            if (info.PrimaryKey.Count > 0 && info.PrimaryKey.All(table.Columns.Contains))
            {
                var indexes = info.PrimaryKey.Select(c => table.Columns.IndexOf(c)).ToArray();
                var seen = new HashSet<string>(StringComparer.Ordinal);
                foreach (var row in table.Rows)
                {
                    if (indexes.Any(i => row[i] is null)) { problems.Add($"{name}: primary key has empty values"); break; }
                    var value = Signature(indexes.Select(i => row[i]));
                    if (!seen.Add(value)) { problems.Add($"{name}: primary key has duplicate values"); break; }
                }
            }
            foreach (var column in info.Columns)
                if (!SafeType.IsMatch(column.Value.Trim())) problems.Add($"{name}.{column.Key}: SQL type is invalid");
        }
        foreach (var rel in plan.Relationships)
        {
            var table = data.Tables.FirstOrDefault(t => t.Name == rel.Table);
            var split = rel.References.Split('.', 2);
            if (table is null || !table.Columns.Contains(rel.Column)) { problems.Add($"{rel.Table}.{rel.Column} does not exist"); continue; }
            if (split.Length != 2) { problems.Add($"Relationship target '{rel.References}' is invalid"); continue; }
            var target = data.Tables.FirstOrDefault(t => t.Name == split[0]);
            if (target is null || !target.Columns.Contains(split[1])) { problems.Add($"{rel.References} does not exist"); continue; }
            // a Foreign Key must point to the whole Primary Key of the other table, or the database rejects it
            if (!plan.Tables.TryGetValue(split[0], out var targetPlan) || targetPlan.PrimaryKey.Count != 1 || targetPlan.PrimaryKey[0] != split[1])
                problems.Add($"{rel.Table}.{rel.Column} points to {rel.References}, which is not the Primary Key of {split[0]}");
            var fkIndex = table.Columns.IndexOf(rel.Column); var pkIndex = target.Columns.IndexOf(split[1]);
            var targets = KeySet(target.Rows.Select(r => r[pkIndex]));
            var missing = table.Rows.Select(r => r[fkIndex]).Where(v => v is not null && !targets.Contains(ValueKey(v))).Take(5).ToList();
            if (missing.Count > 0) problems.Add($"{rel.Table}.{rel.Column} has values not found in {rel.References}: {string.Join(", ", missing)}");
            if (rel.Kind == "one-to-one")
            {
                var values = table.Rows.Select(r => r[fkIndex]).Where(v => v is not null).ToList();
                if (values.Distinct().Count() != values.Count) problems.Add($"{rel.Table}.{rel.Column} is marked one-to-one but contains duplicate values");
            }
        }
        return problems;
    }

    public static string GuessType(WorkbookTable table, string column)
    {
        var columnIndex = table.Columns.IndexOf(column);
        var values = table.Rows.Select(r => r[columnIndex]).Where(v => v is not null).ToList();
        if (values.Count == 0) return "VARCHAR(50)";
        if (values.All(v => v is bool)) return "BOOLEAN";
        if (values.All(v => IsInteger(v))) return values.Any(v => !FitsInt32(v)) ? "BIGINT" : "INTEGER";
        if (values.All(v => IsNumber(v))) return "DECIMAL(10, 2)";
        if (values.All(v => v is DateTime)) return values.Cast<DateTime>().All(d => d.TimeOfDay == TimeSpan.Zero) ? "DATE" : "DATETIME";
        var max = values.Max(v => Convert.ToString(v, CultureInfo.InvariantCulture)?.Length ?? 0);
        return max > 255 ? "TEXT" : $"VARCHAR({(max <= 50 ? 50 : max)})";
    }

    private static List<string> FindPrimaryKey(WorkbookTable table)
    {
        var candidates = new List<(int Score, string Column)>();
        foreach (var col in table.Columns)
        {
            var columnIndex = table.Columns.IndexOf(col);
            var values = table.Rows.Select(r => r[columnIndex]).ToList();
            if (values.Any(v => v is null) || values.Distinct().Count() != values.Count) continue;
            var score = col == "id" ? 3 : col == $"{table.Name}_id" || col == $"{table.Name.TrimEnd('s')}_id" ? 2 : col.EndsWith("id", StringComparison.Ordinal) ? 1 : 0;
            if (values.All(IsInteger)) score++;
            if (score >= 2) candidates.Add((score, col));
        }
        var key = candidates.OrderByDescending(x => x.Score).ThenByDescending(x => x.Column, StringComparer.Ordinal).FirstOrDefault();
        if (key.Column is not null) return [key.Column];

        return [];
    }

    private static bool NameMatches(string col, string table)
    {
        var baseName = col.EndsWith("_id", StringComparison.Ordinal) ? col[..^3] : col;
        return new[] { baseName, baseName + "s", baseName + "es", baseName.EndsWith('y') ? baseName[..^1] + "ies" : baseName }.Contains(table, StringComparer.Ordinal);
    }

    // One text key per value, so looking a value up is a hash lookup instead of a scan of the whole column.
    // Numbers compare by value (1, 1.0 and "1" give the same key).
    private static string ValueKey(object? v)
    {
        if (IsNumber(v))
        {
            try { return Convert.ToDecimal(v, CultureInfo.InvariantCulture).ToString("0.############################", CultureInfo.InvariantCulture); }
            catch (OverflowException) { return Convert.ToString(v, CultureInfo.InvariantCulture) ?? ""; }
        }
        return Convert.ToString(v, CultureInfo.InvariantCulture) ?? "";
    }
    private static HashSet<string> KeySet(IEnumerable<object?> values) =>
        values.Where(v => v is not null).Select(ValueKey).ToHashSet(StringComparer.Ordinal);
    private static string Signature(IEnumerable<object?> values)
    {
        var parts = values.Select(v => Convert.ToString(v, CultureInfo.InvariantCulture) ?? "");
        return string.Concat(parts.Select(part => $"{part.Length}:{part}"));
    }
    private static bool IsInteger(object? v) => v is byte or sbyte or short or ushort or int or uint or long or ulong ||
        v is decimal d && d == decimal.Truncate(d) || v is float f && float.IsFinite(f) && f == MathF.Truncate(f) ||
        v is double dbl && double.IsFinite(dbl) && dbl == Math.Truncate(dbl);
    private static bool FitsInt32(object? v) => v switch
    {
        float f => f >= int.MinValue && f <= int.MaxValue,
        double d => d >= int.MinValue && d <= int.MaxValue,
        _ => Convert.ToDecimal(v, CultureInfo.InvariantCulture) >= int.MinValue && Convert.ToDecimal(v, CultureInfo.InvariantCulture) <= int.MaxValue
    };
    private static bool IsNumber(object? v) => IsInteger(v) || v is float or double or decimal;
}
