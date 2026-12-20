<#
.SYNOPSIS
    Installe ou met à jour le back-office du portfolio sur le VPS.

.DESCRIPTION
    1. Prépare les fichiers de server/ et la copie par défaut des contenus (src/data/content.json).
    2. Les envoie sur le VPS et lance server/install.sh :
       Node.js, compte système dédié, service systemd « portfolio-admin », routes Nginx /api/ et /admin/,
       redirections permanentes (www, anciennes adresses) et page 404.
    3. Vérifie que /api/content répond.

    Les contenus déjà modifiés en ligne (/var/lib/portfolio) ne sont jamais écrasés.
    Mot de passe du back-office, à choisir soi-même sur le serveur :
        ssh -t root@45.147.96.184 portfolio-admin-password

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\deploy-admin.ps1
#>
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Serveur = 'root@45.147.96.184'
$Site    = 'https://clementbertrandportfolio.store'
$SshOpts = @('-o', 'BatchMode=yes', '-o', 'ServerAliveInterval=15')
$Racine  = $PSScriptRoot
$Envoi   = Join-Path $env:TEMP ('portfolio-admin-' + [guid]::NewGuid().ToString('N'))

Write-Host '== Préparation'
New-Item -ItemType Directory -Path $Envoi | Out-Null
$Fichiers = 'admin-server.mjs', 'admin.html', 'admin.js', 'portfolio-admin.service', 'nginx-admin.conf', 'nginx-seo.conf', 'set-password.sh', 'install.sh'
foreach ($f in $Fichiers) {
    # Fins de ligne Unix : les scripts sont exécutés par bash sur le VPS.
    $texte = [IO.File]::ReadAllText((Join-Path $Racine "server\$f")) -replace "`r`n", "`n"
    [IO.File]::WriteAllText((Join-Path $Envoi $f), $texte, (New-Object Text.UTF8Encoding $false))
}
Copy-Item (Join-Path $Racine 'src\data\content.json') (Join-Path $Envoi 'content.default.json')

try {
    Write-Host '== Envoi'
    & ssh @SshOpts $Serveur 'rm -rf /tmp/portfolio-admin && mkdir -m 700 /tmp/portfolio-admin'
    if ($LASTEXITCODE -ne 0) { throw 'Connexion SSH impossible.' }
    & scp @SshOpts -q (Get-ChildItem $Envoi | ForEach-Object FullName) "${Serveur}:/tmp/portfolio-admin/"
    if ($LASTEXITCODE -ne 0) { throw 'Envoi des fichiers impossible.' }

    Write-Host '== Installation sur le VPS'
    & ssh @SshOpts $Serveur 'bash /tmp/portfolio-admin/install.sh'
    if ($LASTEXITCODE -ne 0) { throw 'Installation échouée (voir les messages ci-dessus).' }
}
finally { Remove-Item -Recurse -Force $Envoi }

Write-Host '== Vérification'
$r = Invoke-WebRequest -UseBasicParsing -Uri "$Site/api/content" -TimeoutSec 20
Write-Host ("   {0}  /api/content" -f $r.StatusCode)
Write-Host "Back-office : $Site/admin/"
