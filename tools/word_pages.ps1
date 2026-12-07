param([string]$Path)
# Opens the document read-only in an invisible Word instance and reports
# the page of every heading (detected by font size, no localized strings).
$ErrorActionPreference = 'Stop'
$word = New-Object -ComObject Word.Application
try {
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $doc = $word.Documents.Open($Path, $false, $true)
  Write-Output ("PAGES={0}" -f $doc.ComputeStatistics(2))
  Write-Output ("SHAPES={0} TABLES={1}" -f $doc.InlineShapes.Count, $doc.Tables.Count)
  $index = 0
  foreach ($p in $doc.Paragraphs) {
    $size = $p.Range.Font.Size
    $bold = $p.Range.Font.Bold
    if ($bold -ne 0 -and ($size -eq 14 -or $size -eq 13)) {
      $page = $p.Range.Information(3)
      Write-Output ("IDX {0} PAGE {1} SIZE {2}" -f $index, $page, $size)
      $index++
    }
  }
  $doc.Close(0)
} finally {
  $word.Quit()
}
