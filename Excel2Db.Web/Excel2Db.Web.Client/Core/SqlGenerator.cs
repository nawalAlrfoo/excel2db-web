using System.Globalization;
using System.Text;

namespace Excel2Db.Web.Client.Core;

public static class SqlGenerator
{
    public static readonly string[] Dialects = ["mysql", "mariadb", "postgresql", "mssql", "oracle", "sqlite"];

    public static string Generate(WorkbookData data, SchemaPlan plan, string dialect)
    {
        if (!Dialects.Contains(dialect, StringComparer.Ordinal)) throw new ArgumentOutOfRangeException(nameof(dialect));
        var hasCycle = HasRelationshipCycle(data, plan);
        var order = TableOrder(data, plan);
        var output = new List<string>();
        foreach (var name in order)
        {
            var table = data.Tables.First(t => t.Name == name); var info = plan.Tables[name];
            var lines = table.Columns.Select(c => $"    {Quote(c, dialect)} {MapType(info.Columns[c], dialect)}" +
                (table.Rows.All(r => r[table.Columns.IndexOf(c)] is not null) ? " NOT NULL" : "")).ToList();
            if (info.PrimaryKey.Count > 0) lines.Add($"    PRIMARY KEY ({string.Join(", ", info.PrimaryKey.Select(k => Quote(k, dialect)))})");
            foreach (var rel in plan.Relationships.Where(r => r.Table == name && dialect == "sqlite"))
            {
                var target = rel.References.Split('.', 2);
                if (target.Length == 2) lines.Add($"    FOREIGN KEY ({Quote(rel.Column, dialect)}) REFERENCES {Quote(target[0], dialect)}({Quote(target[1], dialect)})");
            }
            foreach (var rel in plan.Relationships.Where(r => r.Table == name && r.Kind == "one-to-one" && dialect != "mssql" && !info.PrimaryKey.Contains(r.Column)))
                lines.Add($"    UNIQUE ({Quote(rel.Column, dialect)})");
            var suffix = dialect is "mysql" or "mariadb" ? " DEFAULT CHARSET=utf8mb4;" : ";";
            output.Add($"CREATE TABLE {Quote(name, dialect)} (\n{string.Join(",\n", lines)}\n){suffix}");
        }
        if (dialect != "sqlite")
        {
            if (dialect == "mssql")
            {
                foreach (var table in data.Tables)
                {
                    var index = 0;
                    foreach (var rel in plan.Relationships.Where(r => r.Table == table.Name && r.Kind == "one-to-one" && !plan.Tables[table.Name].PrimaryKey.Contains(r.Column)))
                    {
                        index++;
                        output.Add($"CREATE UNIQUE INDEX [UX_excel2db_{index}] ON {Quote(table.Name, dialect)} ({Quote(rel.Column, dialect)}) WHERE {Quote(rel.Column, dialect)} IS NOT NULL;");
                    }
                }
            }
            foreach (var rel in plan.Relationships)
            {
                var target = rel.References.Split('.', 2);
                if (target.Length == 2)
                    output.Add($"ALTER TABLE {Quote(rel.Table, dialect)} ADD FOREIGN KEY ({Quote(rel.Column, dialect)}) REFERENCES {Quote(target[0], dialect)}({Quote(target[1], dialect)}){(hasCycle && (dialect is "postgresql" or "oracle") ? " DEFERRABLE INITIALLY DEFERRED" : "")};");
            }
        }
        if (hasCycle) AddCycleInsertPreamble(output, data, dialect);
        foreach (var name in order)
        {
            var table = data.Tables.First(t => t.Name == name); if (table.Rows.Count == 0) continue;
            var cols = string.Join(", ", table.Columns.Select(c => Quote(c, dialect)));
            var head = $"INSERT INTO {Quote(name, dialect)} ({cols}) VALUES";
            var rows = table.Rows.Select(r => $"({string.Join(", ", r.Select(v => Value(v, dialect)))})").ToList();
            var batch = dialect == "oracle" ? 1 : 1000;
            for (var i = 0; i < rows.Count; i += batch)
            {
                var chunk = rows.Skip(i).Take(batch);
                output.Add(batch == 1 ? $"{head} {chunk.First()};" : head + "\n" + string.Join(",\n", chunk.Select(r => "    " + r)) + ";");
            }
        }
        if (hasCycle) AddCycleInsertEpilogue(output, data, dialect);
        return string.Join("\n\n", output) + "\n";
    }

    private static bool HasRelationshipCycle(WorkbookData data, SchemaPlan plan)
    {
        var graph = data.Tables.ToDictionary(t => t.Name, _ => new HashSet<string>(StringComparer.Ordinal), StringComparer.Ordinal);
        foreach (var rel in plan.Relationships)
        {
            var target = rel.References.Split('.', 2);
            if (target.Length == 2 && graph.ContainsKey(rel.Table) && graph.ContainsKey(target[0])) graph[rel.Table].Add(target[0]);
        }
        var active = new HashSet<string>(StringComparer.Ordinal);
        var complete = new HashSet<string>(StringComparer.Ordinal);
        bool Visit(string table)
        {
            if (active.Contains(table)) return true;
            if (!complete.Add(table)) return false;
            active.Add(table);
            foreach (var target in graph[table]) if (Visit(target)) return true;
            active.Remove(table);
            return false;
        }
        return graph.Keys.Any(Visit);
    }

    private static void AddCycleInsertPreamble(List<string> output, WorkbookData data, string dialect)
    {
        switch (dialect)
        {
            case "mysql":
            case "mariadb":
                output.Add("SET FOREIGN_KEY_CHECKS = 0;");
                break;
            case "postgresql":
                output.Add("BEGIN;");
                break;
            case "sqlite":
                output.Add("BEGIN TRANSACTION;");
                output.Add("PRAGMA defer_foreign_keys = ON;");
                break;
            case "mssql":
                foreach (var table in data.Tables) output.Add($"ALTER TABLE {Quote(table.Name, dialect)} NOCHECK CONSTRAINT ALL;");
                output.Add("BEGIN TRANSACTION;");
                break;
        }
    }

    private static void AddCycleInsertEpilogue(List<string> output, WorkbookData data, string dialect)
    {
        switch (dialect)
        {
            case "mysql":
            case "mariadb":
                output.Add("SET FOREIGN_KEY_CHECKS = 1;");
                break;
            case "postgresql":
            case "sqlite":
            case "oracle":
                output.Add("COMMIT;");
                break;
            case "mssql":
                output.Add("COMMIT TRANSACTION;");
                foreach (var table in data.Tables) output.Add($"ALTER TABLE {Quote(table.Name, dialect)} WITH CHECK CHECK CONSTRAINT ALL;");
                break;
        }
    }

    private static IEnumerable<string> TableOrder(WorkbookData data, SchemaPlan plan)
    {
        var names = data.Tables.Select(t => t.Name).ToList(); var done = new HashSet<string>(StringComparer.Ordinal);
        while (done.Count < names.Count)
        {
            var ready = names.Where(n => !done.Contains(n) && plan.Relationships.Where(r => r.Table == n)
                .Select(r => r.References.Split('.', 2)[0]).Where(x => x != n).All(done.Contains)).ToList();
            if (ready.Count == 0) ready = names.Where(n => !done.Contains(n)).ToList();
            foreach (var name in ready) { done.Add(name); yield return name; }
        }
    }

    private static string Quote(string value, string dialect) => dialect switch
    {
        "mysql" or "mariadb" => "`" + value.Replace("`", "``") + "`",
        "mssql" => "[" + value.Replace("]", "]]" ) + "]",
        _ => "\"" + value.Replace("\"", "\"\"") + "\""
    };

    private static string MapType(string type, string dialect)
    {
        var t = type.Trim(); var up = t.ToUpperInvariant();
        var paren = up.IndexOf('('); var kind = paren < 0 ? up : up[..paren]; var size = paren < 0 ? "" : t[paren..];
        if (dialect == "mssql") return kind switch { "INTEGER" => "INT", "DATETIME" => "DATETIME2", "BOOLEAN" => "BIT", "VARCHAR" => "NVARCHAR" + size, "TEXT" => "NVARCHAR(MAX)", _ => t };
        if (dialect == "oracle") return kind switch { "INTEGER" => "NUMBER(10)", "BIGINT" => "NUMBER(19)", "DECIMAL" or "NUMERIC" => "NUMBER" + size, "VARCHAR" => "NVARCHAR2" + size, "DATETIME" => "TIMESTAMP", "BOOLEAN" => "NUMBER(1)", "TEXT" => "NCLOB", _ => t };
        if ((dialect is "mysql" or "mariadb") && kind == "TEXT") return "LONGTEXT";
        if (dialect == "postgresql" && kind == "DATETIME") return "TIMESTAMP";
        return t;
    }

    private static string Value(object? value, string dialect)
    {
        if (value is null) return "NULL";
        if (value is bool b) return dialect is "mssql" or "oracle" ? (b ? "1" : "0") : (b ? "TRUE" : "FALSE");
        if (value is DateTime date)
        {
            var dateText = date.TimeOfDay == TimeSpan.Zero ? date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) : date.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture);
            if (dialect == "oracle") return date.TimeOfDay == TimeSpan.Zero ? $"DATE '{dateText}'" : $"TIMESTAMP '{dateText}'";
            return $"'{dateText}'";
        }
        if (value is byte or sbyte or short or ushort or int or uint or long or ulong or float or double or decimal)
            return Convert.ToString(value, CultureInfo.InvariantCulture) ?? "NULL";
        var text = Convert.ToString(value, CultureInfo.InvariantCulture)?.Replace("'", "''") ?? "";
        return dialect is "mssql" or "oracle" ? $"N'{text}'" : $"'{text}'";
    }
}
