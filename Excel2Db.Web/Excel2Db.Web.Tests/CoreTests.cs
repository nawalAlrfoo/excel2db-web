using Excel2Db.Web.Client.Core;
using Xunit;

namespace Excel2Db.Web.Tests;

// A small shop: categories → products, customers → orders, and order_items linking orders and products.
public class CoreTests
{
    private static WorkbookTable Table(string name, string[] columns, params object?[][] rows) =>
        new(name, columns.ToList(), rows.Select(r => r.ToList()).ToList());

    // numbers come from Excel as double, like ExcelDataReader gives them
    private static WorkbookData Shop() => new()
    {
        Tables =
        {
            Table("categories", ["id", "name"], [1.0, "Books"], [2.0, "Games"]),
            Table("products", ["id", "title", "category_id", "price"], [1.0, "Atlas", 1.0, 12.5], [2.0, "Chess", 2.0, 30.0], [3.0, "Novel", 1.0, 8.0]),
            Table("customers", ["id", "name"], [1.0, "Sara"], [2.0, "Omar"]),
            Table("orders", ["id", "customer_id"], [1.0, 1.0], [2.0, 1.0], [3.0, 2.0]),
            Table("order_items", ["order_id", "product_id", "quantity"], [1.0, 1.0, 2.0], [1.0, 2.0, 1.0], [2.0, 3.0, 5.0], [3.0, 1.0, 1.0])
        }
    };

    [Fact]
    public void Finds_primary_keys()
    {
        var plan = Analyzer.BuildPlan(Shop());
        Assert.Equal(new[] { "id" }, plan.Tables["categories"].PrimaryKey);
        Assert.Equal(new[] { "id" }, plan.Tables["orders"].PrimaryKey);
    }

    [Fact]
    public void Link_table_gets_a_two_column_key()
    {
        var plan = Analyzer.BuildPlan(Shop());
        Assert.Equal(new[] { "order_id", "product_id" }, plan.Tables["order_items"].PrimaryKey);
    }

    [Theory]
    [InlineData("products", "category_id", "categories.id")]
    [InlineData("orders", "customer_id", "customers.id")]
    [InlineData("order_items", "order_id", "orders.id")]
    [InlineData("order_items", "product_id", "products.id")]
    public void Finds_foreign_keys(string table, string column, string references)
    {
        var plan = Analyzer.BuildPlan(Shop());
        Assert.Contains(plan.Relationships, r => r.Table == table && r.Column == column && r.References == references);
    }

    [Fact]
    public void Finds_exactly_the_four_relationships()
    {
        Assert.Equal(4, Analyzer.BuildPlan(Shop()).Relationships.Count);
    }

    [Fact]
    public void Unique_foreign_key_is_one_to_one()
    {
        var data = new WorkbookData
        {
            Tables =
            {
                Table("users", ["id", "name"], [1.0, "a"], [2.0, "b"]),
                Table("profiles", ["id", "user_id", "bio"], [1.0, 1.0, "x"], [2.0, 2.0, "y"])
            }
        };
        var rel = Assert.Single(Analyzer.BuildPlan(data).Relationships);
        Assert.Equal("one-to-one", rel.Kind);
    }

    [Fact]
    public void Clean_plan_has_no_problems()
    {
        var data = Shop();
        Assert.Empty(Analyzer.Check(data, Analyzer.BuildPlan(data)));
    }

    [Fact]
    public void Foreign_key_to_a_column_that_is_not_the_primary_key_is_a_problem()
    {
        var data = Shop();
        var plan = Analyzer.BuildPlan(data);
        plan.Tables["categories"].PrimaryKey.Clear();
        Assert.Contains(Analyzer.Check(data, plan), p => p.Contains("which is not the Primary Key of categories"));
    }

    [Fact]
    public void Missing_parent_rows_are_a_problem()
    {
        var data = Shop();
        var plan = Analyzer.BuildPlan(data);
        data.Tables.First(t => t.Name == "orders").Rows.Add([4.0, 99.0]);
        Assert.Contains(Analyzer.Check(data, plan), p => p.StartsWith("orders.customer_id has values not found in customers.id"));
    }

    [Fact]
    public void Duplicate_primary_key_is_a_problem()
    {
        var data = Shop();
        var plan = Analyzer.BuildPlan(data);
        data.Tables.First(t => t.Name == "customers").Rows.Add([1.0, "Copy"]);
        Assert.Contains(Analyzer.Check(data, plan), p => p == "customers: primary key has duplicate values");
    }

    [Fact]
    public void Guesses_column_types()
    {
        var plan = Analyzer.BuildPlan(Shop());
        Assert.Equal("INTEGER", plan.Tables["products"].Columns["id"]);
        Assert.Equal("DECIMAL(10, 2)", plan.Tables["products"].Columns["price"]);
        Assert.StartsWith("VARCHAR", plan.Tables["products"].Columns["title"]);
    }

    [Theory]
    [InlineData("mysql")]
    [InlineData("mariadb")]
    [InlineData("postgresql")]
    [InlineData("mssql")]
    [InlineData("oracle")]
    [InlineData("sqlite")]
    public void Writes_sql_for_every_database(string dialect)
    {
        var data = Shop();
        var sql = SqlGenerator.Generate(data, Analyzer.BuildPlan(data), dialect);
        Assert.Equal(5, CountOf(sql, "CREATE TABLE"));
        Assert.Equal(4, CountOf(sql, "FOREIGN KEY"));
        Assert.Contains("INSERT INTO", sql);
    }

    [Fact]
    public void Parent_tables_are_created_before_the_tables_that_point_to_them()
    {
        var data = Shop();
        var sql = SqlGenerator.Generate(data, Analyzer.BuildPlan(data), "sqlite");
        Assert.True(sql.IndexOf("CREATE TABLE \"categories\"", StringComparison.Ordinal) < sql.IndexOf("CREATE TABLE \"products\"", StringComparison.Ordinal));
        Assert.True(sql.IndexOf("CREATE TABLE \"orders\"", StringComparison.Ordinal) < sql.IndexOf("CREATE TABLE \"order_items\"", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("customers: primary key has duplicate values", "customers: المفتاح الرئيسي فيه قيم مكررة")]
    [InlineData("products.category_id points to categories.id, which is not the Primary Key of categories", "products.category_id يشير إلى categories.id، وهو ليس المفتاح الرئيسي للجدول categories")]
    [InlineData("orders.customer_id has values not found in customers.id: 99", "orders.customer_id فيه قيم غير موجودة في customers.id: 99")]
    [InlineData("The selected file is empty.", "الملف المختار فارغ.")]
    [InlineData("something new", "something new")]
    public void Translates_messages_to_arabic(string english, string arabic)
    {
        Assert.Equal(arabic, Messages.Arabic(english));
    }

    private static int CountOf(string text, string part)
    {
        var count = 0;
        for (var i = text.IndexOf(part, StringComparison.Ordinal); i >= 0; i = text.IndexOf(part, i + part.Length, StringComparison.Ordinal)) count++;
        return count;
    }
}
