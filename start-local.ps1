# Library App - Local Dev Startup Script
# Run this once to start everything: docker postgres + backend + expo

$ErrorActionPreference = "Stop"

Write-Host "=== Library App Local Dev ===" -ForegroundColor Cyan

# 1. Start PostgreSQL via Docker
Write-Host "`n[1/4] Starting PostgreSQL..." -ForegroundColor Yellow
docker compose up -d postgres
Start-Sleep -Seconds 3

# 2. Run migrations if needed
Write-Host "`n[2/4] Running database migrations..." -ForegroundColor Yellow
Push-Location backend
npm run migrate
Pop-Location

# 3. Start backend in background
Write-Host "`n[3/4] Starting backend (port 3001)..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PWD\backend'; npm run dev" -WindowStyle Normal

Start-Sleep -Seconds 2

# 4. Start Expo
Write-Host "`n[4/4] Starting Expo..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PWD'; npx expo start" -WindowStyle Normal

Write-Host "`n=== All services started ===" -ForegroundColor Green
Write-Host "Backend:  http://localhost:3001/api/auth/me" -ForegroundColor White
Write-Host "Expo:     Scan QR code in the new window" -ForegroundColor White
Write-Host ""
Write-Host "Demo credentials:" -ForegroundColor Cyan
Write-Host "  admin@demo.com     / Admin@123" -ForegroundColor White
Write-Host "  librarian@demo.com / Admin@123" -ForegroundColor White
Write-Host "  staff@demo.com     / Admin@123" -ForegroundColor White
