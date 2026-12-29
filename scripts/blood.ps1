# Runs blood with the Clang and Windows libraries it needs. Example: scripts\blood.ps1 test
$root = "$env:USERPROFILE\.blood"
$msvc = Get-ChildItem 'C:\BuildTools\VC\Tools\MSVC' -Directory | Sort-Object Name | Select-Object -Last 1
$sdk = Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\Lib' -Directory | Sort-Object Name | Select-Object -Last 1
$env:PATH = "$root\bin;$root\llvm\bin;$env:PATH"
$env:BLOOD_CC = "$root\llvm\bin\clang.exe"
$env:LIB = "$($msvc.FullName)\lib\x64;$($sdk.FullName)\ucrt\x64;$($sdk.FullName)\um\x64"
& "$root\bin\blood.exe" @args
exit $LASTEXITCODE
