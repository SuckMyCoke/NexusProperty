// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Counters.sol";

/**
 * @title PropertyToken
 * @dev ERC721 token representing real estate properties
 * Each token represents a unique real estate property
 */
contract PropertyToken is ERC721, ERC721URIStorage, Ownable {
    using Counters for Counters.Counter;
    
    Counters.Counter private _tokenIdCounter;
    
    // Property information struct
    struct Property {
        uint256 totalValue;          // Total property value in wei
        uint256 totalShares;         // Total fractional shares available
        uint256 sharesIssued;        // Shares currently issued
        string metadataURI;          // IPFS URI for property metadata
        address propertyOwner;       // Original property owner
        bool isActive;               // Property status
        uint256 createdAt;           // Timestamp of property creation
    }
    
    // Mapping from token ID to Property
    mapping(uint256 => Property) public properties;
    
    // Events
    event PropertyCreated(
        uint256 indexed tokenId,
        address indexed owner,
        uint256 totalValue,
        uint256 totalShares,
        string metadataURI
    );
    
    event PropertyUpdated(
        uint256 indexed tokenId,
        uint256 totalValue,
        string metadataURI
    );
    
    constructor() ERC721("NexusPlay Property Token", "NPPT") {}
    
    /**
     * @dev Creates a new property token
     * @param to Address to receive the property token
     * @param totalValue Total value of the property in wei
     * @param totalShares Total number of fractional shares
     * @param metadataURI IPFS URI containing property metadata
     */
    function createProperty(
        address to,
        uint256 totalValue,
        uint256 totalShares,
        string memory metadataURI
    ) public onlyOwner returns (uint256) {
        require(totalValue > 0, "Property value must be greater than 0");
        require(totalShares > 0, "Total shares must be greater than 0");
        require(bytes(metadataURI).length > 0, "Metadata URI cannot be empty");
        
        uint256 tokenId = _tokenIdCounter.current();
        _tokenIdCounter.increment();
        
        _safeMint(to, tokenId);
        _setTokenURI(tokenId, metadataURI);
        
        properties[tokenId] = Property({
            totalValue: totalValue,
            totalShares: totalShares,
            sharesIssued: 0,
            metadataURI: metadataURI,
            propertyOwner: to,
            isActive: true,
            createdAt: block.timestamp
        });
        
        emit PropertyCreated(tokenId, to, totalValue, totalShares, metadataURI);
        
        return tokenId;
    }
    
    /**
     * @dev Updates property information
     * @param tokenId Property token ID
     * @param totalValue New total value
     * @param metadataURI New metadata URI
     */
    function updateProperty(
        uint256 tokenId,
        uint256 totalValue,
        string memory metadataURI
    ) public onlyOwner {
        require(_exists(tokenId), "Property does not exist");
        require(totalValue > 0, "Property value must be greater than 0");
        
        properties[tokenId].totalValue = totalValue;
        properties[tokenId].metadataURI = metadataURI;
        _setTokenURI(tokenId, metadataURI);
        
        emit PropertyUpdated(tokenId, totalValue, metadataURI);
    }
    
    /**
     * @dev Updates the number of shares issued for a property
     * @param tokenId Property token ID
     * @param sharesIssued Number of shares issued
     */
    function updateSharesIssued(uint256 tokenId, uint256 sharesIssued) external onlyOwner {
        require(_exists(tokenId), "Property does not exist");
        require(sharesIssued <= properties[tokenId].totalShares, "Cannot issue more shares than total");
        
        properties[tokenId].sharesIssued = sharesIssued;
    }
    
    /**
     * @dev Deactivates a property
     * @param tokenId Property token ID
     */
    function deactivateProperty(uint256 tokenId) public onlyOwner {
        require(_exists(tokenId), "Property does not exist");
        properties[tokenId].isActive = false;
    }
    
    /**
     * @dev Returns property information
     * @param tokenId Property token ID
     */
    function getProperty(uint256 tokenId) public view returns (Property memory) {
        require(_exists(tokenId), "Property does not exist");
        return properties[tokenId];
    }
    
    /**
     * @dev Returns the total number of properties created
     */
    function getTotalProperties() public view returns (uint256) {
        return _tokenIdCounter.current();
    }
    
    /**
     * @dev Returns the share price for a property
     * @param tokenId Property token ID
     */
    function getSharePrice(uint256 tokenId) public view returns (uint256) {
        require(_exists(tokenId), "Property does not exist");
        Property memory property = properties[tokenId];
        return property.totalValue / property.totalShares;
    }
    
    // Override required functions
    function _burn(uint256 tokenId) internal override(ERC721, ERC721URIStorage) {
        super._burn(tokenId);
    }
    
    function tokenURI(uint256 tokenId) public view override(ERC721, ERC721URIStorage) returns (string memory) {
        return super.tokenURI(tokenId);
    }
    
    function supportsInterface(bytes4 interfaceId) public view override(ERC721, ERC721URIStorage) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}