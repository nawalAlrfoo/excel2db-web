using System.Text.RegularExpressions;

namespace Excel2Db.Web.Client.Core;

// Arabic text for the messages that Analyzer.Check and WorkbookReader write in English.
// The checks keep their English text (the Python library and the tests use it); the page translates for display.
public static class Messages
{
    private static readonly Dictionary<string, string> Fixed = new(StringComparer.Ordinal)
    {
        ["The selected file is empty."] = "الملف المختار فارغ.",
        ["Files must be 25 MB or smaller."] = "يجب ألا يتجاوز حجم الملف 25 ميغابايت.",
        ["Choose an .xlsx, .xlsm, .xls, .ods, .csv, .tsv, or .txt file."] = "اختر ملف ‎.xlsx أو ‎.xlsm أو ‎.xls أو ‎.ods أو ‎.csv أو ‎.tsv أو ‎.txt.",
        ["No non-empty sheets were found in this file."] = "لا توجد في هذا الملف أوراق فيها بيانات.",
        ["This workbook has more than 2 million cells. Split it into smaller files and try again."] = "في هذا الملف أكثر من مليوني خلية. قسّمه إلى ملفات أصغر وحاول مرة أخرى.",
        ["This file has more than 2 million cells. Split it into smaller files and try again."] = "في هذا الملف أكثر من مليوني خلية. قسّمه إلى ملفات أصغر وحاول مرة أخرى.",
        ["This ODS file has no spreadsheet content."] = "ملف ODS هذا لا يحتوي على جدول بيانات.",
        ["The expanded ODS content is too large to process safely."] = "محتوى ملف ODS كبير جدًا ولا يمكن معالجته بأمان."
    };

    // order matters: the general "does not exist" comes last
    private static readonly (Regex Pattern, string Arabic)[] Patterns =
    [
        (new Regex(@"^table '(.+)' is not in the file$"), "الجدول '$1' غير موجود في الملف"),
        (new Regex(@"^(.+): primary key column '(.+)' does not exist$"), "$1: عمود المفتاح الرئيسي '$2' غير موجود"),
        (new Regex(@"^(.+): primary key has empty values$"), "$1: المفتاح الرئيسي فيه قيم فارغة"),
        (new Regex(@"^(.+): primary key has duplicate values$"), "$1: المفتاح الرئيسي فيه قيم مكررة"),
        (new Regex(@"^(.+): SQL type is invalid$"), "$1: نوع SQL غير صالح"),
        (new Regex(@"^(.+) points to (.+), which is not the Primary Key of (.+)$"), "$1 يشير إلى $2، وهو ليس المفتاح الرئيسي للجدول $3"),
        (new Regex(@"^(.+) has values not found in (\S+): (.*)$"), "$1 فيه قيم غير موجودة في $2: $3"),
        (new Regex(@"^(.+) is marked one-to-one but contains duplicate values$"), "$1 محدد كعلاقة واحد لواحد لكن فيه قيم مكررة"),
        (new Regex(@"^Relationship target '(.+)' is invalid$"), "هدف العلاقة '$1' غير صالح"),
        (new Regex(@"^(.+) does not exist$"), "$1 غير موجود")
    ];

    public static string Arabic(string message)
    {
        if (Fixed.TryGetValue(message, out var text)) return text;
        foreach (var (pattern, arabic) in Patterns)
            if (pattern.IsMatch(message)) return pattern.Replace(message, arabic);
        return message;
    }
}
