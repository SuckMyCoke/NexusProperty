// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./PropertyToken.sol";
import "./FractionalToken.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/security/Pausable.sol";

/**
 * @title PropertyManager
 * @dev Main contract for managing real estate fractionalization
 * Handles property listing, share trading, and overall system coordination
 */
contract PropertyManager is Ownable, ReentrancyGuard, Pausable {
    
    PropertyToken public propertyToken;
    
    // Mapping from property ID to fractional token contract
    mapping(uint256 => address) public fractionalTokens;
    
    // Mapping from property ID to property details
    mapping(uint256 => PropertyDetails) public propertyDetails;
    
    // Mapping to track authorized property listers
    mapping(address => bool) public authorizedListers;
    
    // Platform fee percentage (basis points, e.g., 250 = 2.5%)
    uint256 public platformFeePercent = 250;

    // Liquidity reserve percentage retained from purchases (basis points)
    // This portion of the buy payment remains in the contract to fund sells
    // e.g., 1000 = 10%. Defaults to 10%.
    uint256 public liquidityReservePercent = 1000;
    
    // Platform fee collector address
    address public feeCollector;
    
    struct PropertyDetails {
        uint256 propertyId;
        string name;
        string description;
        string location;
        uint256 totalValue;
        uint256 totalShares;
        uint256 sharePrice;
        address fractionalTokenAddress;
        address propertyOwner;
        bool isActive;
        uint256 createdAt;
        uint256 lastUpdated;
    }
    
    // Events
    event PropertyListed(
        uint256 indexed propertyId,
        address indexed owner,
        address fractionalTokenAddress,
        uint256 totalValue,
        uint256 totalShares,
        uint256 sharePrice
    );
    
    event SharesPurchased(
        uint256 indexed propertyId,
        address indexed buyer,
        uint256 shares,
        uint256 totalCost
    );
    
    event SharesSold(
        uint256 indexed propertyId,
        address indexed seller,
        uint256 shares,
        uint256 totalRevenue
    );
    
    event PropertyUpdated(
        uint256 indexed propertyId,
        uint256 newTotalValue,
        uint256 newSharePrice
    );
    
    event DividendDistributed(
        uint256 indexed propertyId,
        uint256 totalDividend
    );
    
    event AuthorizedListerAdded(address indexed lister);
    event AuthorizedListerRemoved(address indexed lister);
    event PlatformFeeUpdated(uint256 newFeePercent);
    event LiquidityReserveUpdated(uint256 newReservePercent);
    event ContractFunded(address indexed from, uint256 amount);
    
    modifier onlyAuthorizedLister() {
        require(authorizedListers[msg.sender] || msg.sender == owner(), "Not authorized to list properties");
        _;
    }
    
    modifier validPropertyId(uint256 propertyId) {
        require(fractionalTokens[propertyId] != address(0), "Property does not exist");
        _;
    }
    
    constructor(address _propertyToken, address _feeCollector) {
        require(_propertyToken != address(0), "Invalid property token address");
        require(_feeCollector != address(0), "Invalid fee collector address");
        
        propertyToken = PropertyToken(_propertyToken);
        feeCollector = _feeCollector;
        
        // Add owner as authorized lister
        authorizedListers[msg.sender] = true;
    }

    // Accept direct ETH transfers to provide liquidity for sells
    receive() external payable {
        emit ContractFunded(msg.sender, msg.value);
    }

    // Optional explicit deposit method
    function deposit() external payable whenNotPaused nonReentrant {
        require(msg.value > 0, "No value sent");
        emit ContractFunded(msg.sender, msg.value);
    }
    
    /**
     * @dev Lists a new property for fractionalization
     * @param name Property name
     * @param description Property description
     * @param location Property location
     * @param totalValue Total property value in wei
     * @param totalShares Total number of fractional shares
     * @param metadataURI IPFS URI for property metadata
     */
    function listProperty(
        string memory name,
        string memory description,
        string memory location,
        uint256 totalValue,
        uint256 totalShares,
        string memory metadataURI
    ) external onlyAuthorizedLister whenNotPaused returns (uint256) {
        require(totalValue > 0, "Total value must be greater than 0");
        require(totalShares > 0, "Total shares must be greater than 0");
        require(bytes(name).length > 0, "Property name cannot be empty");
        
        // Create property token
        uint256 propertyId = propertyToken.createProperty(
            msg.sender,
            totalValue,
            totalShares,
            metadataURI
        );
        
        // Calculate share price
        uint256 sharePrice = totalValue / totalShares;
        
        // Create fractional token contract
        string memory tokenName = string(abi.encodePacked("NexusPlay ", name, " Shares"));
        string memory tokenSymbol = string(abi.encodePacked("NP", _uintToString(propertyId)));
        
        FractionalToken fractionalToken = new FractionalToken(
            tokenName,
            tokenSymbol,
            propertyId,
            totalShares,
            sharePrice,
            address(this)
        );
        
        fractionalTokens[propertyId] = address(fractionalToken);
        
        // Store property details
        propertyDetails[propertyId] = PropertyDetails({
            propertyId: propertyId,
            name: name,
            description: description,
            location: location,
            totalValue: totalValue,
            totalShares: totalShares,
            sharePrice: sharePrice,
            fractionalTokenAddress: address(fractionalToken),
            propertyOwner: msg.sender,
            isActive: true,
            createdAt: block.timestamp,
            lastUpdated: block.timestamp
        });
        
        emit PropertyListed(
            propertyId,
            msg.sender,
            address(fractionalToken),
            totalValue,
            totalShares,
            sharePrice
        );
        
        return propertyId;
    }
    
    /**
     * @dev Purchases fractional shares of a property
     * @param propertyId Property ID
     * @param shares Number of shares to purchase
     */
    function purchaseShares(uint256 propertyId, uint256 shares) 
        external 
        payable 
        validPropertyId(propertyId) 
        whenNotPaused 
        nonReentrant 
    {
        require(shares > 0, "Shares must be greater than 0");
        require(propertyDetails[propertyId].isActive, "Property is not active");
        
        FractionalToken fractionalToken = FractionalToken(fractionalTokens[propertyId]);
        uint256 sharePrice = fractionalToken.sharePrice();
        uint256 totalCost = shares * sharePrice;
        
        require(msg.value >= totalCost, "Insufficient payment");
        
        // Calculate platform fee and liquidity reserve kept by this contract
        uint256 platformFee = (totalCost * platformFeePercent) / 10000;
        uint256 liquidityReserve = (totalCost * liquidityReservePercent) / 10000;
        uint256 ownerRevenue = totalCost - platformFee - liquidityReserve;
        
        // Check if shares are available
        require(
            fractionalToken.totalSupply() + shares <= fractionalToken.maxSupply(),
            "Not enough shares available"
        );
        
        // Mint fractional tokens to buyer
        fractionalToken.mintShares(msg.sender, shares);
        
        // Update property token shares issued
        propertyToken.updateSharesIssued(propertyId, fractionalToken.totalSupply());
        
        // Transfer payments (fee and owner revenue). The liquidityReserve remains in this contract
        if (platformFee > 0) {
            payable(feeCollector).transfer(platformFee);
        }
        payable(propertyDetails[propertyId].propertyOwner).transfer(ownerRevenue);
        
        // Refund excess payment
        if (msg.value > totalCost) {
            payable(msg.sender).transfer(msg.value - totalCost);
        }
        
        emit SharesPurchased(propertyId, msg.sender, shares, totalCost);
    }
    
    /**
     * @dev Sells fractional shares back to the system
     * @param propertyId Property ID
     * @param shares Number of shares to sell
     */
    function sellShares(uint256 propertyId, uint256 shares) 
        external 
        validPropertyId(propertyId) 
        whenNotPaused 
        nonReentrant 
    {
        require(shares > 0, "Shares must be greater than 0");
        
        FractionalToken fractionalToken = FractionalToken(fractionalTokens[propertyId]);
        require(fractionalToken.balanceOf(msg.sender) >= shares, "Insufficient shares");
        
        uint256 sharePrice = fractionalToken.sharePrice();
        uint256 totalRevenue = shares * sharePrice;
        
        // Calculate platform fee
        uint256 platformFee = (totalRevenue * platformFeePercent) / 10000;
        uint256 sellerRevenue = totalRevenue - platformFee;
        
        require(address(this).balance >= sellerRevenue, "Insufficient contract balance");
        
        // Burn fractional tokens
        fractionalToken.burnShares(msg.sender, shares);
        
        // Update property token shares issued
        propertyToken.updateSharesIssued(propertyId, fractionalToken.totalSupply());
        
        // Transfer payment to seller
        payable(msg.sender).transfer(sellerRevenue);
        
        // Transfer platform fee
        if (platformFee > 0) {
            payable(feeCollector).transfer(platformFee);
        }
        
        emit SharesSold(propertyId, msg.sender, shares, sellerRevenue);
    }
    
    /**
     * @dev Distributes dividends to all shareholders of a property
     * @param propertyId Property ID
     */
    function distributeDividends(uint256 propertyId) 
        external 
        payable 
        validPropertyId(propertyId) 
        whenNotPaused 
        nonReentrant 
    {
        require(msg.value > 0, "Dividend amount must be greater than 0");
        require(
            msg.sender == propertyDetails[propertyId].propertyOwner || msg.sender == owner(),
            "Only property owner or admin can distribute dividends"
        );
        
        FractionalToken fractionalToken = FractionalToken(fractionalTokens[propertyId]);
        
        // Transfer dividend to fractional token contract
        fractionalToken.distributeDividend{value: msg.value}(msg.value);
        
        emit DividendDistributed(propertyId, msg.value);
    }
    
    /**
     * @dev Updates property value and share price
     * @param propertyId Property ID
     * @param newTotalValue New total property value
     */
    function updatePropertyValue(uint256 propertyId, uint256 newTotalValue) 
        external 
        onlyAuthorizedLister 
        validPropertyId(propertyId) 
    {
        require(newTotalValue > 0, "New value must be greater than 0");
        
        PropertyDetails storage details = propertyDetails[propertyId];
        uint256 newSharePrice = newTotalValue / details.totalShares;
        
        details.totalValue = newTotalValue;
        details.sharePrice = newSharePrice;
        details.lastUpdated = block.timestamp;
        
        // Update fractional token share price
        FractionalToken(fractionalTokens[propertyId]).updateSharePrice(newSharePrice);
        
        emit PropertyUpdated(propertyId, newTotalValue, newSharePrice);
    }
    
    /**
     * @dev Gets property details
     * @param propertyId Property ID
     */
    function getPropertyDetails(uint256 propertyId) 
        external 
        view 
        validPropertyId(propertyId) 
        returns (PropertyDetails memory) 
    {
        return propertyDetails[propertyId];
    }
    
    /**
     * @dev Gets shareholder information for a property
     * @param propertyId Property ID
     * @param shareholder Shareholder address
     */
    function getShareholderInfo(uint256 propertyId, address shareholder) 
        external 
        view 
        validPropertyId(propertyId) 
        returns (uint256 shares, uint256 ownershipPercent, uint256 unclaimedDividend) 
    {
        FractionalToken fractionalToken = FractionalToken(fractionalTokens[propertyId]);
        shares = fractionalToken.balanceOf(shareholder);
        ownershipPercent = fractionalToken.getOwnershipPercentage(shareholder);
        unclaimedDividend = fractionalToken.getUnclaimedDividend(shareholder);
    }
    
    /**
     * @dev Adds an authorized property lister
     * @param lister Address to authorize
     */
    function addAuthorizedLister(address lister) external onlyOwner {
        require(lister != address(0), "Invalid lister address");
        authorizedListers[lister] = true;
        emit AuthorizedListerAdded(lister);
    }
    
    /**
     * @dev Removes an authorized property lister
     * @param lister Address to remove authorization
     */
    function removeAuthorizedLister(address lister) external onlyOwner {
        authorizedListers[lister] = false;
        emit AuthorizedListerRemoved(lister);
    }
    
    /**
     * @dev Updates platform fee percentage
     * @param newFeePercent New fee percentage in basis points
     */
    function updatePlatformFee(uint256 newFeePercent) external onlyOwner {
        require(newFeePercent <= 1000, "Fee cannot exceed 10%"); // Max 10%
        platformFeePercent = newFeePercent;
        emit PlatformFeeUpdated(newFeePercent);
    }

    /**
     * @dev Updates the liquidity reserve percentage (basis points) retained from purchases
     * @param newReservePercent New reserve percentage in basis points (max 50%)
     */
    function updateLiquidityReservePercent(uint256 newReservePercent) external onlyOwner {
        require(newReservePercent <= 5000, "Reserve cannot exceed 50%");
        liquidityReservePercent = newReservePercent;
        emit LiquidityReserveUpdated(newReservePercent);
    }
    
    /**
     * @dev Updates fee collector address
     * @param newFeeCollector New fee collector address
     */
    function updateFeeCollector(address newFeeCollector) external onlyOwner {
        require(newFeeCollector != address(0), "Invalid fee collector address");
        feeCollector = newFeeCollector;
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
     * @dev Emergency withdrawal for contract owner
     */
    function emergencyWithdraw() external onlyOwner {
        payable(owner()).transfer(address(this).balance);
    }
    
    /**
     * @dev Gets the total number of properties
     */
    function getTotalProperties() external view returns (uint256) {
        return propertyToken.getTotalProperties();
    }
    
    /**
     * @dev Internal function to convert uint to string
     */
    function _uintToString(uint256 value) internal pure returns (string memory) {
        if (value == 0) {
            return "0";
        }
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) {
            digits++;
            temp /= 10;
        }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + uint256(value % 10)));
            value /= 10;
        }
        return string(buffer);
    }
    
}