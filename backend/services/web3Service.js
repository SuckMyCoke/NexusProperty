const { Web3 } = require('web3');
const fs = require('fs');
const path = require('path');

class Web3Service {
  constructor() {
    this.web3 = null;
    this.contracts = {};
    this.accounts = [];
    this.networkId = null;
    this.isConnected = false;
  }

  // Compute gas with 20% buffer, preserving BigInt safety
  computePaddedGas(gasEstimate) {
    if (typeof gasEstimate === 'bigint') {
      return (gasEstimate * 12n) / 10n; // +20%
    }
    const n = Number(gasEstimate);
    if (Number.isFinite(n)) return Math.floor(n * 1.2);
    // Fallback: no padding
    return gasEstimate;
  }

  async initialize() {
    try {
      // Connect to Ganache
      const ganacheUrl = process.env.GANACHE_URL || 'http://127.0.0.1:8545';
      this.web3 = new Web3(ganacheUrl);
      
      // Test connection
      await this.web3.eth.net.isListening();
      console.log('✅ Connected to Ganache blockchain');
      
      // Get network ID
      this.networkId = await this.web3.eth.net.getId();
      console.log(`📡 Network ID: ${this.networkId}`);
      
      // Get accounts
      this.accounts = await this.web3.eth.getAccounts();
      console.log(`👥 Available accounts: ${this.accounts.length}`);
      
      // Load contracts
      await this.loadContracts();
      
      this.isConnected = true;
      console.log('🚀 Web3 service initialized successfully');
      
    } catch (error) {
      console.error('❌ Failed to initialize Web3 service:', error.message);
      throw error;
    }
  }

  async loadContracts() {
    try {
      const buildCandidates = [
        // backend/build (relative to this file)
        path.resolve(__dirname, '../../build'),
        // project root build
        path.resolve(__dirname, '../../../build')
      ];

      const findFirstExisting = (relativePath) => {
        for (const base of buildCandidates) {
          const p = path.join(base, relativePath);
          if (fs.existsSync(p)) return p;
        }
        return null;
      };

      const addressesPath = findFirstExisting('contract-addresses.json');
      // Prefer a contracts directory that actually contains our artifacts
      let contractsDir = null;
      for (const base of buildCandidates) {
        const candidate = path.join(base, 'contracts');
        const pmArtifact = path.join(candidate, 'PropertyManager.json');
        if (fs.existsSync(pmArtifact)) {
          contractsDir = candidate;
          break;
        }
      }

      // Check if contracts are deployed
      if (!addressesPath || !contractsDir) {
        console.warn('⚠️ Contract artifacts/addresses not found. Please run `truffle migrate` first.');
        return;
      }

      const addresses = JSON.parse(fs.readFileSync(addressesPath, 'utf8'));
      
      // Load PropertyToken contract
      if (addresses.PropertyToken) {
        const propertyTokenABI = JSON.parse(
          fs.readFileSync(path.join(contractsDir, 'PropertyToken.json'), 'utf8')
        ).abi;
        
        this.contracts.PropertyToken = new this.web3.eth.Contract(
          propertyTokenABI,
          addresses.PropertyToken
        );
        console.log(`📄 PropertyToken loaded at: ${addresses.PropertyToken}`);
      }
      
      // Load PropertyManager contract
      if (addresses.PropertyManager) {
        const propertyManagerABI = JSON.parse(
          fs.readFileSync(path.join(contractsDir, 'PropertyManager.json'), 'utf8')
        ).abi;
        
        this.contracts.PropertyManager = new this.web3.eth.Contract(
          propertyManagerABI,
          addresses.PropertyManager
        );
        console.log(`🏢 PropertyManager loaded at: ${addresses.PropertyManager}`);
      }
      
      console.log('📋 Smart contracts loaded successfully');
      
    } catch (error) {
      console.error('❌ Failed to load contracts:', error.message);
    }
  }

  // Property Management Functions
  async createProperty(fromAddress, totalValue, totalShares, metadataURI) {
    try {
      if (!this.contracts.PropertyManager) {
        throw new Error('PropertyManager contract not loaded');
      }

      const gasEstimate = await this.contracts.PropertyManager.methods
        .listProperty('Property Name', 'Description', 'Location', totalValue, totalShares, metadataURI)
        .estimateGas({ from: fromAddress });

      const gas = this.computePaddedGas(gasEstimate);

      const result = await this.contracts.PropertyManager.methods
        .listProperty('Property Name', 'Description', 'Location', totalValue, totalShares, metadataURI)
        .send({
          from: fromAddress,
          gas: typeof gas === 'bigint' ? gas.toString() : gas
        });

      return result;
    } catch (error) {
      console.error('❌ Error creating property:', error.message);
      throw error;
    }
  }

  async listPropertyOnChain({ fromAddress, name, description, location, totalValueWei, totalShares, metadataURI }) {
    try {
      if (!this.contracts.PropertyManager) {
        throw new Error('PropertyManager contract not loaded');
      }

  const pm = this.contracts.PropertyManager;
  const method = pm.methods.listProperty(name, description, location, totalValueWei, totalShares, metadataURI);
  const gasEstimate = await method.estimateGas({ from: fromAddress });
  const gas = this.computePaddedGas(gasEstimate);
  const receipt = await method.send({ from: fromAddress, gas: typeof gas === 'bigint' ? gas.toString() : gas });

      // Try to extract propertyId from events
      let propertyId = null;
      if (receipt && receipt.events && receipt.events.PropertyListed && receipt.events.PropertyListed.returnValues) {
        propertyId = receipt.events.PropertyListed.returnValues.propertyId || receipt.events.PropertyListed.returnValues[0];
      }
      return {
        txHash: receipt.transactionHash,
        blockNumber: Number(receipt.blockNumber),
        propertyId: propertyId ? parseInt(propertyId) : null
      };
    } catch (error) {
      console.error('❌ Error listing property on chain:', error.message);
      throw error;
    }
  }

  async purchaseShares(fromAddress, propertyId, shares, value) {
    try {
      if (!this.contracts.PropertyManager) {
        throw new Error('PropertyManager contract not loaded');
      }

      const gasEstimate = await this.contracts.PropertyManager.methods
        .purchaseShares(propertyId, shares)
        .estimateGas({ from: fromAddress, value });

      const gas = this.computePaddedGas(gasEstimate);

      const result = await this.contracts.PropertyManager.methods
        .purchaseShares(propertyId, shares)
        .send({
          from: fromAddress,
          value,
          gas: typeof gas === 'bigint' ? gas.toString() : gas
        });

      return result;
    } catch (error) {
      console.error('❌ Error purchasing shares:', error.message);
      throw error;
    }
  }

  async sellShares(fromAddress, propertyId, shares) {
    try {
      if (!this.contracts.PropertyManager) {
        throw new Error('PropertyManager contract not loaded');
      }

      const gasEstimate = await this.contracts.PropertyManager.methods
        .sellShares(propertyId, shares)
        .estimateGas({ from: fromAddress });

      const gas = this.computePaddedGas(gasEstimate);

      const result = await this.contracts.PropertyManager.methods
        .sellShares(propertyId, shares)
        .send({
          from: fromAddress,
          gas: typeof gas === 'bigint' ? gas.toString() : gas
        });

      return result;
    } catch (error) {
      console.error('❌ Error selling shares:', error.message);
      throw error;
    }
  }

  async distributeDividends(fromAddress, propertyId, dividendAmount) {
    try {
      if (!this.contracts.PropertyManager) {
        throw new Error('PropertyManager contract not loaded');
      }

      const gasEstimate = await this.contracts.PropertyManager.methods
        .distributeDividends(propertyId)
        .estimateGas({ from: fromAddress, value: dividendAmount });

      const gas = this.computePaddedGas(gasEstimate);

      const result = await this.contracts.PropertyManager.methods
        .distributeDividends(propertyId)
        .send({
          from: fromAddress,
          value: dividendAmount,
          gas: typeof gas === 'bigint' ? gas.toString() : gas
        });

      return result;
    } catch (error) {
      console.error('❌ Error distributing dividends:', error.message);
      throw error;
    }
  }

  async updatePropertyValue(fromAddress, propertyId, newTotalValueWei) {
    try {
      if (!this.contracts.PropertyManager) {
        throw new Error('PropertyManager contract not loaded');
      }
      const pm = this.contracts.PropertyManager;
      const method = pm.methods.updatePropertyValue(String(propertyId), String(newTotalValueWei));
      const gasEstimate = await method.estimateGas({ from: fromAddress });
      const gas = this.computePaddedGas(gasEstimate);
  const receipt = await method.send({ from: fromAddress, gas: typeof gas === 'bigint' ? gas.toString() : gas });
  return { txHash: receipt.transactionHash, blockNumber: Number(receipt.blockNumber) };
    } catch (error) {
      console.error('❌ Error updating property value:', error.message);
      throw error;
    }
  }

  async updateLiquidityReservePercent(fromAddress, newReserveBps) {
    try {
      if (!this.contracts.PropertyManager) {
        throw new Error('PropertyManager contract not loaded');
      }
      const pm = this.contracts.PropertyManager;
      const method = pm.methods.updateLiquidityReservePercent(String(newReserveBps));
      const gasEstimate = await method.estimateGas({ from: fromAddress });
      const gas = this.computePaddedGas(gasEstimate);
  const receipt = await method.send({ from: fromAddress, gas: typeof gas === 'bigint' ? gas.toString() : gas });
  return { txHash: receipt.transactionHash, blockNumber: Number(receipt.blockNumber) };
    } catch (error) {
      console.error('❌ Error updating liquidity reserve percent:', error.message);
      throw error;
    }
  }

  // Query Functions
  async getPropertyDetails(propertyId) {
    try {
      if (!this.contracts.PropertyManager) {
        throw new Error('PropertyManager contract not loaded');
      }

      const details = await this.contracts.PropertyManager.methods
        .getPropertyDetails(propertyId)
        .call();

      return details;
    } catch (error) {
      console.error('❌ Error getting property details:', error.message);
      throw error;
    }
  }

  async getOwner() {
    try {
      if (!this.contracts.PropertyManager) {
        throw new Error('PropertyManager contract not loaded');
      }
      const owner = await this.contracts.PropertyManager.methods.owner().call();
      return owner;
    } catch (error) {
      console.error('❌ Error getting owner:', error.message);
      throw error;
    }
  }

  async isAuthorizedLister(address) {
    try {
      if (!this.contracts.PropertyManager) {
        throw new Error('PropertyManager contract not loaded');
      }
      const ok = await this.contracts.PropertyManager.methods.authorizedListers(address).call();
      return !!ok;
    } catch (error) {
      console.error('❌ Error checking authorized lister:', error.message);
      throw error;
    }
  }

  async getShareholderInfo(propertyId, address) {
    try {
      if (!this.contracts.PropertyManager) {
        throw new Error('PropertyManager contract not loaded');
      }

      const info = await this.contracts.PropertyManager.methods
        .getShareholderInfo(propertyId, address)
        .call();

      return {
        shares: info.shares,
        ownershipPercent: info.ownershipPercent,
        unclaimedDividend: info.unclaimedDividend
      };
    } catch (error) {
      console.error('❌ Error getting shareholder info:', error.message);
      throw error;
    }
  }

  async getTotalProperties() {
    try {
      if (!this.contracts.PropertyManager) {
        throw new Error('PropertyManager contract not loaded');
      }

      const total = await this.contracts.PropertyManager.methods
        .getTotalProperties()
        .call();

      return parseInt(total);
    } catch (error) {
      console.error('❌ Error getting total properties:', error.message);
      throw error;
    }
  }

  // Transaction Management
  async getTransaction(txHash) {
    try {
      const [transaction, receipt] = await Promise.all([
        this.web3.eth.getTransaction(txHash),
        this.web3.eth.getTransactionReceipt(txHash)
      ]);

      return {
        transaction,
        receipt,
        confirmations: receipt ? await this.getConfirmations(receipt.blockNumber) : 0
      };
    } catch (error) {
      console.error('❌ Error getting transaction:', error.message);
      throw error;
    }
  }

  async getConfirmations(blockNumber) {
    try {
      const currentBlock = await this.web3.eth.getBlockNumber();
      return currentBlock - blockNumber;
    } catch (error) {
      console.error('❌ Error getting confirmations:', error.message);
      return 0;
    }
  }

  async waitForTransaction(txHash, confirmations = 1) {
    try {
      let receipt = null;
      let attempts = 0;
      const maxAttempts = 60; // 5 minutes at 5 second intervals

      while (!receipt && attempts < maxAttempts) {
        receipt = await this.web3.eth.getTransactionReceipt(txHash);
        
        if (!receipt) {
          await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
          attempts++;
        }
      }

      if (!receipt) {
        throw new Error('Transaction receipt not found after timeout');
      }

      // Wait for required confirmations
      if (confirmations > 1) {
        let currentConfirmations = 0;
        while (currentConfirmations < confirmations) {
          currentConfirmations = await this.getConfirmations(receipt.blockNumber);
          if (currentConfirmations < confirmations) {
            await new Promise(resolve => setTimeout(resolve, 5000));
          }
        }
      }

      return receipt;
    } catch (error) {
      console.error('❌ Error waiting for transaction:', error.message);
      throw error;
    }
  }

  // Utility Functions
  toWei(amount, unit = 'ether') {
    return this.web3.utils.toWei(amount.toString(), unit);
  }

  fromWei(amount, unit = 'ether') {
    return this.web3.utils.fromWei(amount.toString(), unit);
  }

  isValidAddress(address) {
    return this.web3.utils.isAddress(address);
  }

  async getBalance(address) {
    try {
      const balance = await this.web3.eth.getBalance(address);
      return this.fromWei(balance);
    } catch (error) {
      console.error('❌ Error getting balance:', error.message);
      throw error;
    }
  }

  async getGasPrice() {
    try {
      return await this.web3.eth.getGasPrice();
    } catch (error) {
      console.error('❌ Error getting gas price:', error.message);
      throw error;
    }
  }

  async estimateGas(transaction) {
    try {
      return await this.web3.eth.estimateGas(transaction);
    } catch (error) {
      console.error('❌ Error estimating gas:', error.message);
      throw error;
    }
  }

  // Network Information
  async getNetworkInfo() {
    try {
      const [
        networkId,
        chainId,
        blockNumber,
        gasPrice,
        accounts
      ] = await Promise.all([
        this.web3.eth.net.getId(),
        this.web3.eth.getChainId(),
        this.web3.eth.getBlockNumber(),
        this.web3.eth.getGasPrice(),
        this.web3.eth.getAccounts()
      ]);

      return {
        networkId,
        chainId,
        blockNumber,
        gasPrice,
        accountsCount: accounts.length,
        isConnected: this.isConnected
      };
    } catch (error) {
      console.error('❌ Error getting network info:', error.message);
      return {
        isConnected: false,
        error: error.message
      };
    }
  }

  // Event Listening
  async subscribeToEvents(contractName, eventName, callback) {
    try {
      if (!this.contracts[contractName]) {
        throw new Error(`Contract ${contractName} not loaded`);
      }

      const subscription = this.contracts[contractName].events[eventName]();
      subscription.on('data', callback);
      subscription.on('error', console.error);

      return subscription;
    } catch (error) {
      console.error('❌ Error subscribing to events:', error.message);
      throw error;
    }
  }

  // Cleanup
  async cleanup() {
    try {
      if (this.web3 && this.web3.currentProvider) {
        if (this.web3.currentProvider.disconnect) {
          this.web3.currentProvider.disconnect();
        }
      }
      this.isConnected = false;
      console.log('✅ Web3 service cleaned up');
    } catch (error) {
      console.error('❌ Error cleaning up Web3 service:', error.message);
    }
  }
}

// Export singleton instance
const web3Service = new Web3Service();
module.exports = web3Service;