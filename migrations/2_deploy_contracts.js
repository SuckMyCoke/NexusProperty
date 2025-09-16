const PropertyToken = artifacts.require("PropertyToken");
const PropertyManager = artifacts.require("PropertyManager");

module.exports = async function (deployer, network, accounts) {
  // Get the deployer account (first account in Ganache)
  const deployerAccount = accounts[0];
  const feeCollectorAccount = accounts[1]; // Use second account as fee collector
  
  console.log("Deploying contracts...");
  console.log("Deployer account:", deployerAccount);
  console.log("Fee collector account:", feeCollectorAccount);
  
  try {
    // Deploy PropertyToken first
    console.log("Deploying PropertyToken...");
    await deployer.deploy(PropertyToken);
    const propertyTokenInstance = await PropertyToken.deployed();
    console.log("PropertyToken deployed at:", propertyTokenInstance.address);
    
    // Deploy PropertyManager with PropertyToken address and fee collector
    console.log("Deploying PropertyManager...");
    await deployer.deploy(
      PropertyManager, 
      propertyTokenInstance.address,
      feeCollectorAccount
    );
    const propertyManagerInstance = await PropertyManager.deployed();
    console.log("PropertyManager deployed at:", propertyManagerInstance.address);
    
    // Set PropertyManager as owner of PropertyToken
    console.log("Setting PropertyManager as PropertyToken owner...");
    await propertyTokenInstance.transferOwnership(propertyManagerInstance.address);
    console.log("Ownership transferred successfully");
    
    console.log("\n=== Deployment Summary ===");
    console.log("PropertyToken:", propertyTokenInstance.address);
    console.log("PropertyManager:", propertyManagerInstance.address);
    console.log("Fee Collector:", feeCollectorAccount);
    console.log("========================\n");
    
    // Save contract addresses to a file for frontend use
    const fs = require('fs');
    const contractAddresses = {
      PropertyToken: propertyTokenInstance.address,
      PropertyManager: propertyManagerInstance.address,
      FeeCollector: feeCollectorAccount,
      network: network,
      deployedAt: new Date().toISOString()
    };
    
    fs.writeFileSync(
      './build/contract-addresses.json', 
      JSON.stringify(contractAddresses, null, 2)
    );
    
    console.log("Contract addresses saved to build/contract-addresses.json");
    
  } catch (error) {
    console.error("Deployment failed:", error);
    throw error;
  }
};