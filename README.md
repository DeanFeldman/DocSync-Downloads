# DocSync

**[Visit the DocSync website](https://deanfeldman.github.io/DocSync-Downloads/)** for downloads, product information and the Windows setup guide.

DocSync is a Windows desktop app for editing related Word documents. Open a set of DOCX files, edit in the embedded ONLYOFFICE editor, and apply changes to matching paragraphs across the set. DocSync stores your documents and version history on your device.

## Download for Windows

Get `DocSync-Setup-latest.exe` and the accompanying `SHA256SUMS.txt` from the [latest release](https://github.com/DeanFeldman/DocSync-Downloads/releases/latest). The installer is currently unsigned, so Windows may show a SmartScreen warning. You can verify the installer with PowerShell before running it.

```powershell
Get-FileHash .\DocSync-Setup-latest.exe -Algorithm SHA256
```

Compare the result with the entry for `DocSync-Setup-latest.exe` in `SHA256SUMS.txt`.

## Set up the editor

DocSync requires a one-time local ONLYOFFICE Docs setup on Windows. [Follow the Windows setup guide](docs/local-onlyoffice-windows.md).
