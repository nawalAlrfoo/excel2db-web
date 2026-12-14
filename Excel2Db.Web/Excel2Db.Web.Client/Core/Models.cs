namespace Excel2Db.Web.Client.Core;

public sealed class WorkbookData
{
    public List<WorkbookTable> Tables { get; } = [];
}

public sealed class WorkbookTable(string name, List<string> columns, List<List<object?>> rows)
{
    public string Name { get; set; } = name;
    public List<string> Columns { get; } = columns;
    public List<List<object?>> Rows { get; } = rows;
    public int Count => Rows.Count;
}

public sealed class TablePlan
{
    public List<string> PrimaryKey { get; set; } = [];
    public Dictionary<string, string> Columns { get; set; } = new(StringComparer.Ordinal);
}

public sealed class Relationship
{
    public string Table { get; set; } = "";
    public string Column { get; set; } = "";
    public string References { get; set; } = "";
    public string Kind { get; set; } = "one-to-many";
}

public sealed class SchemaPlan
{
    public Dictionary<string, TablePlan> Tables { get; set; } = new(StringComparer.Ordinal);
    public List<Relationship> Relationships { get; set; } = [];
}

public sealed class AnalysisResult(WorkbookData data, SchemaPlan plan)
{
    public WorkbookData Data { get; } = data;
    public SchemaPlan Plan { get; } = plan;
    public List<string> Problems { get; set; } = [];
}
