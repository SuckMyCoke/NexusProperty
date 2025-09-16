// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/Pausable.sol";

/**
 * @title FractionalToken
 * @dev ERC20 token representing fractional ownership of real estate properties
 * Each property will have its own set of fractional tokens
 */
contract FractionalToken is ERC20, ERC20Burnable, Ownable, Pausable {
    
    // Property ID this token represents
    uint256 public propertyId;
    
    // Price per share in wei
    uint256 public sharePrice;
    
    // Maximum supply of fractional tokens
    uint256 public maxSupply;
    
    // Property manager contract address
    address public propertyManager;
    
    // Dividend per share accumulated
    uint256 public dividendPerShare;
    
    // Mapping to track claimed dividends per address
    mapping(address => uint256) public dividendClaimed;
    
    // Events
    event SharesPurchased(address indexed buyer, uint256 amount, uint256 cost);
    event SharesSold(address indexed seller, uint256 amount, uint256 revenue);
    event DividendDistributed(uint256 totalDividend, uint256 dividendPerShare);
    event DividendClaimed(address indexed shareholder, uint256 amount);
    
    modifier onlyPropertyManager() {
        require(msg.sender == propertyManager, "Only property manager can call this");
        _;
    }
    
    constructor(
        string memory name,
        string memory symbol,
        uint256 _propertyId,
        uint256 _maxSupply,
        uint256 _sharePrice,
        address _propertyManager
    ) ERC20(name, symbol) {
        propertyId = _propertyId;
        maxSupply = _maxSupply;
        sharePrice = _sharePrice;
        propertyManager = _propertyManager;
    }
    
    /**
     * @dev Mints fractional tokens to buyer
     * @param to Address to receive the tokens
     * @param amount Number of tokens to mint
     */
    function mintShares(address to, uint256 amount) external onlyPropertyManager whenNotPaused {
        require(totalSupply() + amount <= maxSupply, "Exceeds maximum supply");
        _mint(to, amount);
        
        emit SharesPurchased(to, amount, amount * sharePrice);
    }
    
    /**
     * @dev Burns fractional tokens from seller
     * @param from Address to burn tokens from
     * @param amount Number of tokens to burn
     */
    function burnShares(address from, uint256 amount) external onlyPropertyManager whenNotPaused {
        require(balanceOf(from) >= amount, "Insufficient shares");
        _burn(from, amount);
        
        emit SharesSold(from, amount, amount * sharePrice);
    }
    
    /**
     * @dev Updates the share price
     * @param newPrice New price per share in wei
     */
    function updateSharePrice(uint256 newPrice) external onlyPropertyManager {
        require(newPrice > 0, "Price must be greater than 0");
        sharePrice = newPrice;
    }
    
    /**
     * @dev Distributes dividends to all shareholders
     * @param totalDividend Total dividend amount to distribute
     */
    function distributeDividend(uint256 totalDividend) external payable onlyPropertyManager {
        require(totalDividend > 0, "Dividend must be greater than 0");
        require(msg.value >= totalDividend, "Insufficient ETH sent");
        require(totalSupply() > 0, "No shares issued");
        
        uint256 dividendPerToken = totalDividend / totalSupply();
        dividendPerShare += dividendPerToken;
        
        emit DividendDistributed(totalDividend, dividendPerToken);
    }
    
    /**
     * @dev Allows shareholders to claim their dividends
     */
    function claimDividend() external whenNotPaused {
        uint256 shareholderBalance = balanceOf(msg.sender);
        require(shareholderBalance > 0, "No shares owned");
        
        uint256 totalDividendOwed = shareholderBalance * dividendPerShare;
        uint256 claimedAmount = dividendClaimed[msg.sender];
        uint256 dividendToClaim = totalDividendOwed - claimedAmount;
        
        require(dividendToClaim > 0, "No dividend to claim");
        require(address(this).balance >= dividendToClaim, "Insufficient contract balance");
        
        dividendClaimed[msg.sender] = totalDividendOwed;
        
        payable(msg.sender).transfer(dividendToClaim);
        
        emit DividendClaimed(msg.sender, dividendToClaim);
    }
    
    /**
     * @dev Returns the unclaimed dividend amount for a shareholder
     * @param shareholder Address of the shareholder
     */
    function getUnclaimedDividend(address shareholder) external view returns (uint256) {
        uint256 shareholderBalance = balanceOf(shareholder);
        if (shareholderBalance == 0) return 0;
        
        uint256 totalDividendOwed = shareholderBalance * dividendPerShare;
        uint256 claimedAmount = dividendClaimed[shareholder];
        
        return totalDividendOwed > claimedAmount ? totalDividendOwed - claimedAmount : 0;
    }
    
    /**
     * @dev Returns the percentage ownership of a shareholder
     * @param shareholder Address of the shareholder
     */
    function getOwnershipPercentage(address shareholder) external view returns (uint256) {
        if (totalSupply() == 0) return 0;
        return (balanceOf(shareholder) * 10000) / totalSupply(); // Returns percentage * 100 (e.g., 1000 = 10%)
    }
    
    /**
     * @dev Pauses the contract
     */
    function pause() external onlyOwner {
        _pause();
    }
    
    /**
     * @dev Unpauses the contract
     */
    function unpause() external onlyOwner {
        _unpause();
    }
    
    /**
     * @dev Updates the property manager address
     * @param newPropertyManager New property manager address
     */
    function updatePropertyManager(address newPropertyManager) external onlyOwner {
        require(newPropertyManager != address(0), "Invalid address");
        propertyManager = newPropertyManager;
    }
    
    /**
     * @dev Override transfer to update dividend claims on transfer
     */
    function _beforeTokenTransfer(
        address from,
        address to,
        uint256 amount
    ) internal override whenNotPaused {
        super._beforeTokenTransfer(from, to, amount);
        
        // Update dividend claims for both sender and receiver
        if (from != address(0) && dividendPerShare > 0) {
            _updateDividendClaim(from);
        }
        if (to != address(0) && dividendPerShare > 0) {
            _updateDividendClaim(to);
        }
    }
    
    /**
     * @dev Internal function to update dividend claims
     * @param shareholder Address of the shareholder
     */
    function _updateDividendClaim(address shareholder) internal {
        uint256 shareholderBalance = balanceOf(shareholder);
        if (shareholderBalance > 0) {
            uint256 totalDividendOwed = shareholderBalance * dividendPerShare;
            if (dividendClaimed[shareholder] < totalDividendOwed) {
                dividendClaimed[shareholder] = totalDividendOwed;
            }
        }
    }
    
    /**
     * @dev Emergency withdrawal function for owner
     */
    function emergencyWithdraw() external onlyOwner {
        payable(owner()).transfer(address(this).balance);
    }
    
    /**
     * @dev Returns contract balance
     */
    function getContractBalance() external view returns (uint256) {
        return address(this).balance;
    }
}