const express = require('express');
const fs = require('fs');
const path = require('path');
const { Property, Transaction, ShareOwnership } = require('../models');
const { auth, requireRole } = require('../middleware/auth');
const { blockchainLimiter } = require('../middleware/rateLimiter');
const { asyncHandler, createError } = require('../middleware/errorHandler');
const web3Service = require('../services/web3Service');

const router = express.Router();

// Get blockchain network status
router.get('/status', asyncHandler(async (req, res) => {
  try {
    const networkInfo = await web3Service.getNetworkInfo();
    const isConnected = await web3Service.isConnected();

    res.json({
      success: true,
      data: {
        isConnected,
        network: networkInfo,
        contractAddresses: {
          propertyManager: process.env.PROPERTY_MANAGER_ADDRESS,
          propertyToken: process.env.PROPERTY_TOKEN_ADDRESS,
          fractionalToken: process.env.FRACTIONAL_TOKEN_ADDRESS
        }
      }
    });
  } catch (error) {
    res.json({
      success: false,
      message: 'Blockchain connection failed',
      error: error.message
    });
  }
}));

// Get contract information
router.get('/contracts', asyncHandler(async (req, res) => {
  const contractsDir = path.join(__dirname, '../../build/contracts');
  const addressesFile = path.join(__dirname, '../../build/contract-addresses.json');
  let addresses = {};
  try {
    if (fs.existsSync(addressesFile)) {
      addresses = JSON.parse(fs.readFileSync(addressesFile, 'utf8')) || {};
    }
  } catch {}

  const safeReadAbi = (file) => {
    try {
      const p = path.join(contractsDir, file);
      if (!fs.existsSync(p)) return null;
      const j = JSON.parse(fs.readFileSync(p, 'utf8'));
      return j.abi || null;
    } catch {
      return null;
    }
  };

  const pmAbi = safeReadAbi('PropertyManager.json');
  const ptAbi = safeReadAbi('PropertyToken.json');
  const ftAbi = safeReadAbi('FractionalToken.json');

  const contracts = {
    propertyManager: {
      address: addresses.PropertyManager || process.env.PROPERTY_MANAGER_ADDRESS || null,
      abi: pmAbi
    },
    propertyToken: {
      address: addresses.PropertyToken || process.env.PROPERTY_TOKEN_ADDRESS || null,
      abi: ptAbi
    },
    fractionalToken: {
      address: addresses.FractionalToken || process.env.FRACTIONAL_TOKEN_ADDRESS || null,
      abi: ftAbi
    }
  };

  res.json({ success: true, data: contracts });
}));

// Sync blockchain events
router.post('/sync', auth, requireRole(['admin']), blockchainLimiter, asyncHandler(async (req, res) => {
  const { fromBlock, toBlock } = req.body;

  try {
    const events = await web3Service.getEvents(fromBlock, toBlock);
    
    let processedEvents = 0;
    const results = [];

    for (const event of events) {
      try {
        await processBlockchainEvent(event);
        processedEvents++;
        results.push({
          event: event.event,
          blockNumber: event.blockNumber,
          transactionHash: event.transactionHash,
          status: 'processed'
        });
      } catch (error) {
        results.push({
          event: event.event,
          blockNumber: event.blockNumber,
          transactionHash: event.transactionHash,
          status: 'failed',
          error: error.message
        });
      }
    }

    res.json({
      success: true,
      message: `Processed ${processedEvents} out of ${events.length} events`,
      data: {
        totalEvents: events.length,
        processedEvents,
        results
      }
    });

  } catch (error) {
    throw createError.internal(`Failed to sync blockchain events: ${error.message}`);
  }
}));

// Process a specific transaction
router.post('/process-transaction', auth, requireRole(['admin']), asyncHandler(async (req, res) => {
  const { transactionHash } = req.body;

  if (!transactionHash) {
    throw createError.validation('Transaction hash is required');
  }

  try {
    const receipt = await web3Service.getTransactionReceipt(transactionHash);
    
    if (!receipt) {
      throw createError.notFound('Transaction not found on blockchain');
    }

    // Find related transaction in our database
    const transaction = await Transaction.findOne({ transactionHash });
    
    if (!transaction) {
      throw createError.notFound('Transaction not found in database');
    }

    // Update transaction status based on blockchain status
    if (receipt.status === '0x1') {
      transaction.status = 'completed';
      transaction.blockNumber = receipt.blockNumber;
    } else {
      transaction.status = 'failed';
      transaction.errorMessage = 'Transaction failed on blockchain';
    }

    await transaction.save();

    // Process any related effects
    if (transaction.status === 'completed') {
      await processTransactionEffects(transaction);
    }

    res.json({
      success: true,
      message: 'Transaction processed successfully',
      data: {
        transaction,
        receipt
      }
    });

  } catch (error) {
    throw createError.internal(`Failed to process transaction: ${error.message}`);
  }
}));

// Get transaction receipt from blockchain
router.get('/transaction/:hash', asyncHandler(async (req, res) => {
  const { hash } = req.params;

  try {
    const receipt = await web3Service.getTransactionReceipt(hash);
    
    if (!receipt) {
      throw createError.notFound('Transaction not found on blockchain');
    }

    // Get our database transaction
    const dbTransaction = await Transaction.findOne({ transactionHash: hash })
      .populate('propertyId', 'title')
      .populate('userId', 'username')
      .lean();

    res.json({
      success: true,
      data: {
        blockchainReceipt: receipt,
        databaseTransaction: dbTransaction
      }
    });

  } catch (error) {
    throw createError.internal(`Failed to get transaction: ${error.message}`);
  }
}));

// Validate wallet address
router.post('/validate-address', asyncHandler(async (req, res) => {
  const { address } = req.body;

  if (!address) {
    throw createError.validation('Address is required');
  }

  const isValid = web3Service.isValidAddress(address);

  res.json({
    success: true,
    data: {
      address,
      isValid
    }
  });
}));

// Get wallet balance
router.get('/balance/:address', asyncHandler(async (req, res) => {
  const { address } = req.params;

  if (!web3Service.isValidAddress(address)) {
    throw createError.validation('Invalid wallet address');
  }

  try {
    const balance = await web3Service.getBalance(address);

    res.json({
      success: true,
      data: {
        address,
        balance,
        balanceFormatted: web3Service.formatEther(balance)
      }
    });

  } catch (error) {
    throw createError.internal(`Failed to get balance: ${error.message}`);
  }
}));

// Get property token information
router.get('/property/:propertyId/token', asyncHandler(async (req, res) => {
  const { propertyId } = req.params;

  const property = await Property.findById(propertyId);
  if (!property) {
    throw createError.notFound('Property not found');
  }

  if (!property.tokenId) {
    throw createError.notFound('Property is not tokenized');
  }

  try {
    const tokenInfo = await web3Service.getPropertyTokenInfo(property.tokenId);

    res.json({
      success: true,
      data: {
        property: {
          id: property._id,
          title: property.title,
          tokenId: property.tokenId,
          contractAddress: property.contractAddress
        },
        tokenInfo
      }
    });

  } catch (error) {
    throw createError.internal(`Failed to get token info: ${error.message}`);
  }
}));

// Get user's token balances
router.get('/user/:address/tokens', asyncHandler(async (req, res) => {
  const { address } = req.params;

  if (!web3Service.isValidAddress(address)) {
    throw createError.validation('Invalid wallet address');
  }

  try {
    // Get all properties the user has tokens for
    const shareOwnerships = await ShareOwnership.find({})
      .populate('userId', 'walletAddress')
      .populate('propertyId', 'title tokenId')
      .lean();

    const userTokens = shareOwnerships.filter(ownership => 
      ownership.userId.walletAddress && 
      ownership.userId.walletAddress.toLowerCase() === address.toLowerCase()
    );

    const tokenBalances = await Promise.all(
      userTokens.map(async (ownership) => {
        try {
          const balance = await web3Service.getFractionalTokenBalance(
            ownership.propertyId.tokenId,
            address
          );

          return {
            propertyId: ownership.propertyId._id,
            propertyTitle: ownership.propertyId.title,
            tokenId: ownership.propertyId.tokenId,
            balance,
            databaseShares: ownership.shares
          };
        } catch (error) {
          return {
            propertyId: ownership.propertyId._id,
            propertyTitle: ownership.propertyId.title,
            tokenId: ownership.propertyId.tokenId,
            balance: 0,
            databaseShares: ownership.shares,
            error: error.message
          };
        }
      })
    );

    res.json({
      success: true,
      data: {
        address,
        tokenBalances
      }
    });

  } catch (error) {
    throw createError.internal(`Failed to get token balances: ${error.message}`);
  }
}));

// Distribute dividends (admin only)
router.post('/dividends/distribute', auth, requireRole(['admin']), blockchainLimiter, asyncHandler(async (req, res) => {
  const { propertyId, amount, description } = req.body;

  if (!propertyId || !amount || amount <= 0) {
    throw createError.validation('Property ID and valid amount are required');
  }

  const property = await Property.findById(propertyId);
  if (!property) {
    throw createError.notFound('Property not found');
  }

  if (!property.tokenId) {
    throw createError.conflict('Property is not tokenized');
  }

  try {
    // Execute dividend distribution on blockchain
    const blockchainResult = await web3Service.distributeDividends(
      property.tokenId,
      amount,
      description || `Dividend payment for ${property.title}`
    );

    // Get all shareholders
    const shareholders = await ShareOwnership.find({ propertyId })
      .populate('userId', 'username walletAddress')
      .lean();

    // Create dividend transactions
    const dividendTransactions = await Promise.all(
      shareholders.map(async (ownership) => {
        const dividendAmount = (ownership.sharePercentage / 100) * amount;
        
        const transaction = new Transaction({
          type: 'dividend',
          propertyId,
          userId: ownership.userId._id,
          shares: ownership.shares,
          amount: dividendAmount,
          description: description || `Dividend payment for ${property.title}`,
          transactionHash: blockchainResult.transactionHash,
          blockNumber: blockchainResult.blockNumber,
          status: 'completed'
        });

        return await transaction.save();
      })
    );

    res.json({
      success: true,
      message: `Dividends distributed successfully to ${shareholders.length} shareholders`,
      data: {
        property: {
          id: property._id,
          title: property.title
        },
        totalAmount: amount,
        shareholderCount: shareholders.length,
        transactions: dividendTransactions,
        blockchainResult
      }
    });

  } catch (error) {
    throw createError.internal(`Failed to distribute dividends: ${error.message}`);
  }
}));

// Get blockchain events for a property
router.get('/property/:propertyId/events', asyncHandler(async (req, res) => {
  const { propertyId } = req.params;
  const { fromBlock, toBlock } = req.query;

  const property = await Property.findById(propertyId);
  if (!property) {
    throw createError.notFound('Property not found');
  }

  if (!property.tokenId) {
    throw createError.notFound('Property is not tokenized');
  }

  try {
    const events = await web3Service.getPropertyEvents(
      property.tokenId,
      fromBlock,
      toBlock
    );

    res.json({
      success: true,
      data: {
        property: {
          id: property._id,
          title: property.title,
          tokenId: property.tokenId
        },
        events
      }
    });

  } catch (error) {
    throw createError.internal(`Failed to get property events: ${error.message}`);
  }
}));

// Estimate gas for a transaction
router.post('/estimate-gas', auth, asyncHandler(async (req, res) => {
  const { operation, propertyId, shares, amount } = req.body;

  if (!operation) {
    throw createError.validation('Operation type is required');
  }

  if (!req.user.walletAddress) {
    throw createError.validation('Wallet address is required');
  }

  try {
    let gasEstimate;

    switch (operation) {
      case 'buy_shares':
        if (!propertyId || !shares) {
          throw createError.validation('Property ID and shares are required for buy operation');
        }
        const property = await Property.findById(propertyId);
        if (!property) {
          throw createError.notFound('Property not found');
        }
        gasEstimate = await web3Service.estimateGas(
          'purchaseShares',
          [property.tokenId, shares, req.user.walletAddress, amount]
        );
        break;

      case 'sell_shares':
        if (!propertyId || !shares) {
          throw createError.validation('Property ID and shares are required for sell operation');
        }
        const sellProperty = await Property.findById(propertyId);
        if (!sellProperty) {
          throw createError.notFound('Property not found');
        }
        gasEstimate = await web3Service.estimateGas(
          'sellShares',
          [sellProperty.tokenId, shares, req.user.walletAddress, amount]
        );
        break;

      default:
        throw createError.validation('Unsupported operation type');
    }

    const gasPrice = await web3Service.getGasPrice();
    const estimatedCost = gasEstimate * gasPrice;

    res.json({
      success: true,
      data: {
        operation,
        gasEstimate,
        gasPrice,
        estimatedCost,
        estimatedCostFormatted: web3Service.formatEther(estimatedCost)
      }
    });

  } catch (error) {
    throw createError.internal(`Failed to estimate gas: ${error.message}`);
  }
}));

// Helper function to process blockchain events
async function processBlockchainEvent(event) {
  switch (event.event) {
    case 'PropertyCreated':
      // Handle property creation event
      break;
    case 'SharesPurchased':
      // Handle shares purchase event
      break;
    case 'SharesSold':
      // Handle shares sale event
      break;
    case 'DividendDistributed':
      // Handle dividend distribution event
      break;
    default:
      console.log(`Unknown event type: ${event.event}`);
  }
}

// Helper function to process transaction effects
async function processTransactionEffects(transaction) {
  switch (transaction.type) {
    case 'share_purchase':
      // Update property available shares
      await Property.findByIdAndUpdate(
        transaction.propertyId,
        { $inc: { availableShares: -transaction.shares } }
      );
      break;
    case 'share_sale':
      // Update property available shares
      await Property.findByIdAndUpdate(
        transaction.propertyId,
        { $inc: { availableShares: transaction.shares } }
      );
      break;
    default:
      // No additional effects needed
  }
}

module.exports = router;