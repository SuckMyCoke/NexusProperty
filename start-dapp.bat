@echo off
echo ================================================
echo      Real Estate Fractionalization dApp
echo           Quick Start Script
echo ================================================
echo.

echo [1/6] Checking if Ganache is running...
echo Please make sure Ganache is running on port 8545
echo Press any key when Ganache is ready...
pause >nul

echo.
echo [2/6] Starting MongoDB...
net start MongoDB 2>nul
if errorlevel 1 (
    echo MongoDB service not found, please start MongoDB manually
    echo Press any key when MongoDB is running...
    pause >nul
)

echo.
echo [3/6] Installing dependencies...
if not exist "node_modules" (
    echo Installing Node.js dependencies...
    npm install
)

echo.
echo [4/6] Compiling smart contracts...
truffle compile

echo.
echo [5/6] Deploying contracts to Ganache...
truffle migrate --reset --network development

echo.
echo [6/6] Starting enhanced server (API + Frontend)...
if not exist "node_modules" (
    echo Installing dependencies (root)...
    npm install
)

echo.
echo Starting enhanced server...
start cmd /k "node enhanced-server.js"

echo.
echo ================================================
echo           SYSTEM STARTUP COMPLETE!
echo ================================================
echo.
echo Next steps:
echo 1. Configure MetaMask with Ganache network
echo 2. Import Ganache accounts to MetaMask
echo 3. Open http://localhost:3000 in your browser
echo.
echo Enhanced server is running in a separate window
echo.
pause