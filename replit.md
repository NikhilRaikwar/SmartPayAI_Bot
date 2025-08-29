# Overview

This is a Telegram bot application that enables users to create and manage Smart Contract Account (SCA) wallets using Circle's Developer Controlled Wallets SDK. The bot provides a seamless interface for cross-chain wallet operations, USDC transactions, and balance management across multiple blockchain networks. The application consists of a Node.js backend service that integrates with Telegram's Bot API and Circle's wallet infrastructure, along with a Next.js frontend component.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Backend Architecture
The core application is built using Node.js with a modular service-oriented architecture:

- **Main Entry Point**: `src/index.js` creates an HTTP server and initializes the Telegram service
- **Service Layer**: Organized into specialized services for different responsibilities:
  - `TelegramService`: Handles bot commands and user interactions
  - `CircleService`: Manages Circle API operations for wallet creation, transactions, and balances
  - `NetworkService`: Manages blockchain network configurations and switching
  - `StorageService`: Handles local file-based storage for wallet data

## Frontend Architecture
The frontend uses Next.js 13+ with the App Router architecture:

- **Framework**: Next.js with static export configuration for deployment flexibility
- **UI Components**: Comprehensive shadcn/ui component library with Radix UI primitives
- **Styling**: Tailwind CSS with custom design tokens and dark mode support
- **Type Safety**: Full TypeScript configuration with strict mode enabled

## Data Storage
The application uses a simple file-based storage system:

- **Wallet Data**: Stored in `data/wallets.json` as a flat JSON structure mapping user IDs to wallet information
- **Network Configuration**: Static configuration in `data/networks.json` containing blockchain network details
- **No Database**: Deliberately lightweight approach using local JSON files for data persistence

## Authentication and Security
Security is handled through multiple layers:

- **Circle API Integration**: Uses API keys and entity secrets for secure communication with Circle's infrastructure
- **Telegram Bot Authentication**: Secured through Telegram's bot token system
- **Credential Management**: Environment-based configuration for sensitive data
- **User Isolation**: Each Telegram user gets isolated wallet storage

## Blockchain Integration
Multi-chain support through Circle's infrastructure:

- **Network Support**: Configured for multiple testnets and mainnets (Ethereum, Arbitrum, Polygon, Avalanche, Solana)
- **USDC Operations**: Specialized handling for USDC token operations across different networks
- **Cross-Chain Transfer Protocol (CCTP)**: Configuration for cross-chain USDC transfers with domain mapping
- **Smart Contract Accounts**: Utilizes Circle's SCA wallet technology for enhanced security

## Command Processing
The bot implements a command-based interaction model:

- **Command Routing**: Pattern-based message routing using regular expressions
- **State Management**: Stateless design with user data retrieved from storage per operation
- **Error Handling**: Comprehensive error handling with user-friendly messages
- **Transaction Management**: Asynchronous transaction processing with status updates

## Configuration Management
Environment-driven configuration system:

- **Network Configuration**: Flexible network switching with environment-based defaults
- **API Configuration**: Centralized configuration for Circle and Telegram API credentials
- **Token Addressing**: Network-specific USDC token addresses and identifiers

# External Dependencies

## Circle Integration
- **@circle-fin/developer-controlled-wallets**: Primary SDK for wallet operations, transaction management, and balance queries
- **@circle-fin/smart-contract-platform**: Additional Circle platform integration for enhanced functionality
- **Circle API**: RESTful API integration for wallet creation, transaction execution, and account management

## Telegram Bot Platform
- **node-telegram-bot-api**: Complete Telegram Bot API wrapper for message handling, command processing, and user interaction management
- **Telegram Bot API**: Direct integration with Telegram's messaging platform for real-time user communication

## Blockchain Networks
- **Multi-chain Support**: Integration with Ethereum, Arbitrum, Polygon, Avalanche, and Solana networks
- **Testnet Integration**: Support for development networks including Sepolia, Fuji, Amoy, and Devnet
- **USDC Token Contracts**: Network-specific USDC token contract addresses for transaction processing

## Development and Utility Libraries
- **uuid**: Unique identifier generation for transaction tracking and wallet operations
- **axios**: HTTP client library used by Circle SDKs for API communication
- **dotenv**: Environment variable management for secure configuration
- **nodemon**: Development-time auto-reload functionality for improved developer experience

## Frontend Dependencies
- **Next.js**: React-based framework with App Router for modern web application development
- **Tailwind CSS**: Utility-first CSS framework with extensive customization
- **shadcn/ui Components**: Pre-built accessible UI components built on Radix UI primitives
- **Radix UI**: Low-level UI primitives for building accessible design systems
- **TypeScript**: Type safety and enhanced developer experience
- **ESLint**: Code quality and consistency enforcement