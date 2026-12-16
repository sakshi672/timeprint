param([ValidateSet('dev', 'build', 'test', 'check')][string]$Task = 'test')
$ErrorActionPreference = 'Stop'
$nativeRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $nativeRoot

# Prefer the isolated toolchain installed for this workspace. No system PATH edits.
if (Test-Path -LiteralPath (Join-Path $nativeRoot '.tools/cargo/bin/cargo.exe')) {
    $env:CARGO_HOME = Join-Path $nativeRoot '.tools/cargo'
    $env:RUSTUP_HOME = Join-Path $nativeRoot '.tools/rustup'
    $env:PATH = (Join-Path $nativeRoot '.tools/cargo/bin') + ';' + $env:PATH
    # The isolated stable toolchain was verified as the exact pinned release.
    $env:RUSTUP_TOOLCHAIN = 'stable'
    $nativeVersion = & rustc --version
    if ($nativeVersion -notmatch '^rustc 1\.100\.1 ') { throw 'Expected Rust 1.100.1; install the pinned toolchain before proceeding.' }
}
switch ($Task) {
    'test' { & cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml }
    'check' { & cargo clippy --locked --manifest-path apps/desktop/src-tauri/Cargo.toml -- -D warnings }
    'build' { & npm.cmd exec --yes --package=pnpm@10.11.0 -- pnpm --filter '@timeprint/desktop' tauri build --debug --no-bundle }
    'dev' { & npm.cmd exec --yes --package=pnpm@10.11.0 -- pnpm --filter '@timeprint/desktop' tauri dev }
}
exit $LASTEXITCODE
