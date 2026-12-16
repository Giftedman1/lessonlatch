param([switch]$Immediate,[switch]$FixedPrice,[switch]$PublicMarketplace)
if($PublicMarketplace){ $FixedPrice=$true }
$ErrorActionPreference='Stop'
$d=Join-Path (Get-Process com.docker.backend | Select-Object -First 1 -ExpandProperty Path | Split-Path) 'bin/docker.exe'
$n='lessonlatch-phase7-auth-'+[guid]::NewGuid().ToString('N').Substring(0,8)
$pg="$n-db"; $auth="$n-api"; $mail="$n-mail"
& $d network create --internal $n | Out-Null
try {
  & $d run --rm -d --pull never --network $n --name $pg -e POSTGRES_HOST_AUTH_METHOD=trust public.ecr.aws/supabase/postgres:17.11.0.011 | Out-Null
  & $d run --rm -d --pull never --network $n --name $mail public.ecr.aws/supabase/mailpit:v1.31.3 | Out-Null
  for($i=0;$i -lt 30;$i++){if((& $d inspect --format '{{.State.Health.Status}}' $pg) -eq 'healthy'){break}; Start-Sleep -Seconds 1}
  $key=[guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N')
  $pass=[guid]::NewGuid().ToString('N')
  "alter role supabase_auth_admin password '$pass';" | & $d exec -i $pg psql -X -q -v ON_ERROR_STOP=1 -U supabase_admin -d postgres
  if($LASTEXITCODE -ne 0){throw 'Fixture Auth role setup failed'}
  $confirmMode=if($Immediate){"true"}else{"false"}
  & $d run -d --pull never --network $n --name $auth -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 -e API_EXTERNAL_URL=http://auth.fixture.invalid -e GOTRUE_DB_DRIVER=postgres -e "GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin:$pass@$($pg):5432/postgres?sslmode=disable" -e GOTRUE_SITE_URL=http://localhost:3200 -e "GOTRUE_JWT_SECRET=$key" -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e "GOTRUE_MAILER_AUTOCONFIRM=$confirmMode" -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_SMTP_ADMIN_EMAIL=noreply@example.invalid -e "GOTRUE_SMTP_HOST=$mail" -e GOTRUE_SMTP_PORT=1025 -e GOTRUE_SMTP_MAX_FREQUENCY=10s public.ecr.aws/supabase/gotrue:v2.197.0 | Out-Null
  $ready=$false
  for($i=0;$i -lt 25;$i++){& $d exec $auth wget -q --spider http://localhost:9999/health *> $null; if($LASTEXITCODE -eq 0){$ready=$true;break}; Start-Sleep -Seconds 1}
  if(-not $ready){
    & $d logs --tail 5 $auth 2>&1 | ForEach-Object { $_.ToString() -replace 'postgres://[^ "]+','[fixture DB URI]' }
    throw 'GoTrue did not become healthy'
  }
  'Disposable GoTrue healthy'
  $files=@((Get-Item tests/database/storage-fixture.sql))
  $files+=@(Get-ChildItem -File supabase/migrations -Filter '*.sql' | Sort-Object Name)
  $files+=@(Get-Item supabase/proposed/202612120016_public_identity.sql,supabase/proposed/202612120017_marketplace_catalogue.sql,supabase/proposed/202612120018_marketplace_publication.sql,tests/database/phase7-public-identity.test.sql,tests/database/phase7-marketplace.test.sql,supabase/proposed/202612120019_lesson_progress.sql,supabase/proposed/202612120020_sponsored_checkout.sql,tests/database/phase7-sponsored-learning.test.sql)
  foreach($f in $files){
    "Running $($f.Name)"
    [IO.File]::ReadAllText($f.FullName) | & $d exec -i $pg psql -X -q -1 -v ON_ERROR_STOP=1 -U supabase_admin -d postgres
    if($LASTEXITCODE -ne 0){throw "$($f.Name) failed"}
  }
  foreach($f in @(Get-Item supabase/proposed/202612120021_market_worker.sql,supabase/proposed/202612120022_market_gateway_roles.sql,tests/database/phase7-market-worker.test.sql)) {
    "Running $($f.Name)"
    [IO.File]::ReadAllText($f.FullName) | & $d exec -i $pg psql -X -q -1 -v ON_ERROR_STOP=1 -U supabase_admin -d postgres
    if($LASTEXITCODE -ne 0){throw "$($f.Name) failed"}
  }
  if($FixedPrice) {
    foreach($f in @(Get-Item supabase/proposed/202612120025_marketplace_purchase_only.sql,tests/database/phase7-fixed-price.test.sql)) {
      "Running $($f.Name)"
      [IO.File]::ReadAllText($f.FullName) | & $d exec -i $pg psql -X -q -1 -v ON_ERROR_STOP=1 -U supabase_admin -d postgres
      if($LASTEXITCODE -ne 0){throw "$($f.Name) failed"}
    }
    node tests/phase7-global-cap.mjs $d $pg fixed-price
  } else {
    node tests/phase7-global-cap.mjs $d $pg
  }
  if($LASTEXITCODE -ne 0){throw "Concurrent global-cap fixture failed"}
  if($PublicMarketplace){
    $marketFiles=Get-Item supabase/proposed/202612120026_marketplace_qa_window.sql,tests/database/marketplace-qa-window.test.sql,supabase/proposed/202612120027_marketplace_qa_upgrade.sql,tests/database/marketplace-qa-upgrade.test.sql,supabase/proposed/202612120028_marketplace_public_window.sql,tests/database/marketplace-public-window.test.sql
    foreach($file in $marketFiles){
      [IO.File]::ReadAllText($file.FullName) | & $d exec -i $pg psql -X -q -1 -v ON_ERROR_STOP=1 -U supabase_admin -d postgres
      if($LASTEXITCODE -ne 0){ throw "$($file.Name) failed" }
    }
    "update lessonlatch.programs set name='Earlier cap fixture' where name='Prior exposure fixture';" | & $d exec -i $pg psql -X -q -v ON_ERROR_STOP=1 -U supabase_admin -d postgres
    if($LASTEXITCODE -ne 0){ throw 'Previous cap fixture cleanup failed' }
    node tests/phase7-global-cap.mjs $d $pg fixed-price
    if($LASTEXITCODE -ne 0){ throw 'Concurrent public policy test failed' }
  }
  'Disposable DB permissions passed'
  $probe=(Resolve-Path $(if($Immediate){"tests/phase7-immediate-auth-fixture.mjs"}else{"tests/phase7-mail-fixture.mjs"})).Path
  & $d run --rm --pull never --network $n --mount "type=bind,source=$probe,target=/probe.mjs,readonly" node:22.23.3-bookworm node /probe.mjs "http://${auth}:9999" "http://${mail}:8025"
  if($LASTEXITCODE -ne 0){throw 'Disposable mail workflow failed'}
} finally {
  foreach($c in @($auth,$mail,$pg)){ & $d stop $c 2>$null | Out-Null }
  & $d rm $auth 2>$null | Out-Null
  & $d network rm $n | Out-Null
}
