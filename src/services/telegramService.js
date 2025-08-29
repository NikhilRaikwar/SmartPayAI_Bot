const TelegramBot = require("node-telegram-bot-api");
const config = require("../config/index.js");
const CircleService = require("./circleService");
const storageService = require("./storageService");
const networkService = require("./networkService");
const AIService = require("./aiService");
const paymentHistoryService = require("./paymentHistoryService");

class TelegramService {
  constructor() {
    if (!config?.telegram?.botToken) {
      throw new Error("Telegram bot token is missing");
    }
    this.bot = new TelegramBot(config.telegram.botToken, { polling: true });
    this.circleService = new CircleService(this.bot);
    this.aiService = new AIService();
    this.pendingPayments = new Map(); // Store pending payment approvals
    this.initializeCircleSDK().catch((error) => {
      console.error("Failed to initialize Circle SDK:", error);
    });
    this.setupCommands();
  }

  async initializeCircleSDK() {
    try {
      await this.circleService.init();
    } catch (error) {
      console.error("Error initializing Circle SDK:", error);
    }
  }

  setupCommands() {
    this.bot.onText(/\/start/, this.handleStart.bind(this));
    this.bot.onText(/\/createWallet/, this.handleCreateWallet.bind(this));
    this.bot.onText(/\/balance/, this.handleBalance.bind(this));
    this.bot.onText(/\/send (.+)/, this.handleSend.bind(this));
    this.bot.onText(/\/address/, this.handleAddress.bind(this));
    this.bot.onText(/\/walletId/, this.handleWalletId.bind(this));
    this.bot.onText(/\/network (.+)/, this.handleNetwork.bind(this));
    this.bot.onText(/\/networks/, this.handleListNetworks.bind(this));
    
    // New AI-powered invoice commands
    this.bot.onText(/\/invoice/, this.handleInvoiceUpload.bind(this));
    this.bot.onText(/\/history/, this.handlePaymentHistory.bind(this));
    this.bot.onText(/\/stats/, this.handlePaymentStats.bind(this));
    this.bot.onText(/\/insights/, this.handlePaymentInsights.bind(this));
    this.bot.onText(/\/setup/, this.handleSetupHelp.bind(this));
    
    // Handle photo uploads
    this.bot.on('photo', this.handlePhotoUpload.bind(this));
    
    // Handle callback queries for payment approval
    this.bot.on('callback_query', this.handleCallbackQuery.bind(this));
  }

  async handleStart(msg) {
    const chatId = msg.chat.id;
    const message = `🤖 Welcome to AI-Powered Invoice & Payment Bot!\n\n💰 Wallet Commands:\n/createWallet - Create a wallet\n/address - Get wallet address\n/balance - Check USDC balance\n/send <address> <amount> - Send USDC\n/network <network> - Switch network\n/networks - List available networks\n\n🧾 AI Invoice Features:\n/invoice - Upload invoice for AI processing\n📷 Send photo - AI extracts payment details\n/history - View payment history\n/stats - Payment statistics\n/insights - AI payment insights\n\n🔧 Setup & Help:\n/setup - Setup and API key help\n\n💡 Simply send a photo of any invoice or receipt to get started!`;
    await this.bot.sendMessage(chatId, message);
  }

  async handleNetwork(msg, match) {
    const chatId = msg.chat.id;
    const networkName = match[1].toUpperCase();

    try {
      const networkService = require("./networkService");
      const network = networkService.setNetwork(networkName);
      await this.bot.sendMessage(
        chatId,
        `Switched to network: ${network.name} ${network.isTestnet ? "(Testnet)" : ""}\nUSDC Address: ${network.usdcAddress}`,
      );
    } catch (error) {
      await this.bot.sendMessage(
        chatId,
        `Error: Invalid network. Use /networks to see available networks.`,
      );
    }
  }

  async handleListNetworks(msg) {
    const chatId = msg.chat.id;
    const networkService = require("./networkService");
    const networks = networkService.getAllNetworks();

    const networksMessage = Object.entries(networks)
      .map(
        ([key, network]) =>
          `${network.name} ${network.isTestnet ? "(Testnet)" : ""}`,
      )
      .join("\n");

    await this.bot.sendMessage(
      chatId,
      `Available networks:\n${networksMessage}\n\nUse /network <name> to switch networks`,
    );
  }

  async handleCreateWallet(msg) {
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    const networkService = require("./networkService");
    const currentNetwork = networkService.getCurrentNetwork();

    try {
      await this.circleService.init();
      const userWallets = storageService.getWallet(userId) || {};
      if (userWallets[currentNetwork.name]) {
        await this.bot.sendMessage(
          chatId,
          `You already have a wallet on ${currentNetwork.name}!\n` +
            `Your wallet address: ${userWallets[currentNetwork.name].address}\n\n` +
            `Use /network <network-name> to switch networks if you want to create a wallet on another network.`,
        );
        return;
      }

      const networkName = currentNetwork.name;
      const walletResponse = await this.circleService.createWallet();
      if (!walletResponse?.walletData?.data?.wallets?.[0]) {
        throw new Error(
          "Failed to create wallet - invalid response from Circle API",
        );
      }

      storageService.saveWallet(userId, {
        ...(storageService.getWallet(userId) || {}),
        [networkName]: {
          walletId: walletResponse.walletId,
          address: walletResponse.walletData.data.wallets[0].address,
        },
      });

      await this.bot.sendMessage(
        chatId,
        `✅ Wallet created on ${networkName}!\nAddress: ${walletResponse.walletData.data.wallets[0].address}`,
      );
    } catch (error) {
      console.error("Wallet creation error:", error);
      
      let userMessage = "❌ Error creating wallet: ";
      
      if (error.message.includes("Malformed API key")) {
        userMessage += "Invalid Circle API key format. Please contact the administrator to update the API key configuration.\n\nUse /setup for more information about API key requirements.";
      } else if (error.message.includes("401")) {
        userMessage += "Authentication failed with Circle API. The API key may be invalid or the Entity Secret may not be registered.\n\nUse /setup for help with configuration.";
      } else if (error.message.includes("Invalid Circle API key format")) {
        userMessage += "The Circle API key is not in the correct format. Please contact the administrator.\n\nUse /setup for more information.";
      } else {
        const errorMessage = error.response?.data?.message || error.message || "Unknown error occurred";
        userMessage += errorMessage + "\n\nPlease try again later or use /setup for help.";
      }
      
      await this.bot.sendMessage(chatId, userMessage);
    }
  }

  async handleBalance(msg) {
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    const currentNetwork = networkService.getCurrentNetwork().name;

    try {
      const wallets = storageService.getWallet(userId);
      if (!wallets || !wallets[currentNetwork]) {
        await this.bot.sendMessage(
          chatId,
          "Create a wallet first with /createWallet",
        );
        return;
      }

      const balance = await this.circleService.getWalletBalance(
        wallets[currentNetwork].walletId,
      );
      await this.bot.sendMessage(
        chatId,
        `USDC Balance on ${balance.network}: ${balance.usdc} USDC`,
      );
    } catch (error) {
      console.error("Error in handleBalance:", error);
      await this.bot.sendMessage(
        chatId,
        "Error getting balance. Try again later.",
      );
    }
  }

  async handleAddress(msg) {
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    const currentNetwork = networkService.getCurrentNetwork().name;

    const wallets = storageService.getWallet(userId);
    if (!wallets || !wallets[currentNetwork]) {
      await this.bot.sendMessage(
        chatId,
        `No wallet found for ${currentNetwork}. Create one with /createWallet`,
      );
      return;
    }

    await this.bot.sendMessage(
      chatId,
      `Wallet address on ${currentNetwork}: ${wallets[currentNetwork].address}`,
    );
  }

  async handleWalletId(msg) {
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    const currentNetwork = networkService.getCurrentNetwork().name;

    const wallets = storageService.getWallet(userId);
    if (!wallets || !wallets[currentNetwork]) {
      await this.bot.sendMessage(
        chatId,
        `No wallet found for ${currentNetwork}. Create one with /createWallet`,
      );
      return;
    }

    await this.bot.sendMessage(
      chatId,
      `Wallet ID on ${currentNetwork}: ${wallets[currentNetwork].walletId}`,
    );
  }

  async handleSend(msg, match) {
    const chatId = msg.chat.id;
    const userId = msg.from.id.toString();
    try {
      const currentNetwork = networkService.getCurrentNetwork().name;
      const wallets = storageService.getWallet(userId);
      if (!wallets || !wallets[currentNetwork]) {
        throw new Error(
          `No wallet found for ${currentNetwork}. Please create a wallet first using /createWallet`,
        );
      }

      const params = match[1].split(" ");
      if (params.length !== 2) {
        throw new Error("Invalid format. Use: /send <address> <amount>");
      }

      const [destinationAddress, amount] = params;
      await this.bot.sendMessage(
        chatId,
        `Processing transaction on ${currentNetwork}...`,
      );

      const txResponse = await this.circleService.sendTransaction(
        wallets[currentNetwork].walletId,
        destinationAddress,
        amount,
      );

      const message =
        `✅ Transaction submitted on ${currentNetwork}!\n\n` +
        `Amount: ${amount} USDC\n` +
        `To: ${destinationAddress}\n` +
        `Transaction ID: ${txResponse.id}`;

      await this.bot.sendMessage(chatId, message);
    } catch (error) {
      console.error("Error sending transaction:", error);
      await this.bot.sendMessage(
        chatId,
        `❌ Error: ${error.message || "Failed to send transaction. Please try again later."}`,
      );
    }
  }

  // New AI-powered invoice handlers
  async handleInvoiceUpload(msg) {
    const chatId = msg.chat.id;
    const message = `📸 Please send a photo of your invoice or receipt.\n\nI'll analyze it with AI and extract:\n• Merchant name\n• Amount to pay\n• Due date\n• Payment details\n\nThen I'll help you process the payment with USDC!`;
    await this.bot.sendMessage(chatId, message);
  }

  async handlePhotoUpload(msg) {
    const chatId = msg.chat.id;
    const userId = msg.from.id.toString();

    try {
      await this.bot.sendMessage(chatId, "🔍 Analyzing invoice with AI...");

      // Get the largest photo size
      const photo = msg.photo[msg.photo.length - 1];
      const fileId = photo.file_id;

      // Download the photo
      const fileLink = await this.bot.getFileLink(fileId);
      const response = await require('axios').get(fileLink, {
        responseType: 'arraybuffer'
      });
      
      const imageBuffer = Buffer.from(response.data);
      const mimeType = response.headers['content-type'] || 'image/jpeg';

      // Process with AI
      const invoiceData = await this.aiService.processInvoice(imageBuffer, mimeType);

      if (!invoiceData || invoiceData.confidence < 0.5) {
        await this.bot.sendMessage(chatId, 
          "❌ Unable to extract reliable invoice data from this image. Please try with a clearer photo of an invoice or receipt."
        );
        return;
      }

      // Store pending payment for approval
      const paymentId = Date.now().toString();
      this.pendingPayments.set(paymentId, {
        userId,
        chatId,
        invoiceData,
        timestamp: new Date().toISOString()
      });

      // Create approval message with inline keyboard
      const keyboard = {
        inline_keyboard: [
          [
            { text: '✅ Approve Payment', callback_data: `approve_${paymentId}` },
            { text: '❌ Cancel', callback_data: `cancel_${paymentId}` }
          ],
          [
            { text: '✏️ Edit Amount', callback_data: `edit_${paymentId}` }
          ]
        ]
      };

      const message = `🧾 Invoice Analysis Complete!\n\n` +
        `💼 Merchant: ${invoiceData.merchant_name}\n` +
        `💰 Amount: ${invoiceData.total_amount} ${invoiceData.currency || 'USD'}\n` +
        `📅 Due Date: ${invoiceData.due_date || 'Not specified'}\n` +
        `📝 Description: ${invoiceData.description || 'No description'}\n` +
        `🏷️ Category: ${invoiceData.category}\n` +
        `📊 Confidence: ${Math.round(invoiceData.confidence * 100)}%\n\n` +
        `${invoiceData.payment_address ? `🔗 Payment Address: ${invoiceData.payment_address}\n\n` : ''}` +
        `Would you like to process this payment?`;

      await this.bot.sendMessage(chatId, message, { reply_markup: keyboard });

    } catch (error) {
      console.error('Error processing photo:', error);
      await this.bot.sendMessage(chatId, 
        `❌ Error processing invoice: ${error.message}\nPlease try again with a different image.`
      );
    }
  }

  async handleCallbackQuery(query) {
    const chatId = query.message.chat.id;
    const userId = query.from.id.toString();
    const data = query.data;

    try {
      const [action, paymentId] = data.split('_');
      const pendingPayment = this.pendingPayments.get(paymentId);

      if (!pendingPayment || pendingPayment.userId !== userId) {
        await this.bot.answerCallbackQuery(query.id, { text: "Payment not found or expired" });
        return;
      }

      switch (action) {
        case 'approve':
          await this.processApprovedPayment(chatId, userId, pendingPayment);
          break;
        case 'cancel':
          this.pendingPayments.delete(paymentId);
          await this.bot.editMessageText("❌ Payment cancelled.", {
            chat_id: chatId,
            message_id: query.message.message_id
          });
          break;
        case 'edit':
          await this.bot.answerCallbackQuery(query.id, { text: "Please use /send command to manually enter payment details" });
          break;
      }

      await this.bot.answerCallbackQuery(query.id);

    } catch (error) {
      console.error('Error handling callback query:', error);
      await this.bot.answerCallbackQuery(query.id, { text: "Error processing request" });
    }
  }

  async processApprovedPayment(chatId, userId, pendingPayment) {
    try {
      const { invoiceData } = pendingPayment;
      const currentNetwork = networkService.getCurrentNetwork().name;
      const wallets = storageService.getWallet(userId);

      if (!wallets || !wallets[currentNetwork]) {
        await this.bot.sendMessage(chatId, 
          "❌ No wallet found. Please create a wallet first using /createWallet"
        );
        return;
      }

      // Use provided payment address or ask for it
      let destinationAddress = invoiceData.payment_address;
      if (!destinationAddress) {
        await this.bot.sendMessage(chatId, 
          "⚠️ No payment address found in invoice. Please use /send command to manually process this payment."
        );
        return;
      }

      await this.bot.sendMessage(chatId, "💸 Processing payment...");

      // Send the transaction
      const txResponse = await this.circleService.sendTransaction(
        wallets[currentNetwork].walletId,
        destinationAddress,
        invoiceData.total_amount
      );

      // Categorize the payment with AI
      const categoryData = await this.aiService.categorizePayment(
        invoiceData.merchant_name,
        invoiceData.description,
        parseFloat(invoiceData.total_amount)
      );

      // Save to payment history
      const paymentRecord = {
        merchant: invoiceData.merchant_name,
        amount: invoiceData.total_amount,
        currency: invoiceData.currency || 'USD',
        description: invoiceData.description,
        category: categoryData.category,
        subcategory: categoryData.subcategory,
        transactionId: txResponse.id,
        destinationAddress,
        network: currentNetwork,
        status: 'completed',
        invoiceNumber: invoiceData.invoice_number,
        dueDate: invoiceData.due_date,
        taxDeductible: categoryData.tax_deductible,
        businessRelated: categoryData.business_related,
        tags: categoryData.tags,
        aiNotes: categoryData.notes
      };

      paymentHistoryService.savePayment(userId, paymentRecord);

      // Send success message
      const successMessage = `✅ Payment Processed Successfully!\n\n` +
        `💰 Amount: ${invoiceData.total_amount} ${invoiceData.currency || 'USD'}\n` +
        `💼 Merchant: ${invoiceData.merchant_name}\n` +
        `🔗 Transaction ID: ${txResponse.id}\n` +
        `🏷️ Category: ${categoryData.category}\n` +
        `📊 Business Related: ${categoryData.business_related}\n` +
        `💡 AI Notes: ${categoryData.notes}`;

      await this.bot.editMessageText(successMessage, {
        chat_id: chatId,
        message_id: pendingPayment.messageId
      });

      // Clean up pending payment
      this.pendingPayments.delete(pendingPayment.paymentId);

    } catch (error) {
      console.error('Error processing approved payment:', error);
      await this.bot.sendMessage(chatId, 
        `❌ Error processing payment: ${error.message}`
      );
    }
  }

  async handlePaymentHistory(msg) {
    const chatId = msg.chat.id;
    const userId = msg.from.id.toString();

    try {
      const recentPayments = paymentHistoryService.getRecentPayments(userId, 10);
      
      if (recentPayments.length === 0) {
        await this.bot.sendMessage(chatId, "📝 No payment history found. Start by uploading an invoice!");
        return;
      }

      let message = "📋 Recent Payment History:\n\n";
      recentPayments.forEach((payment, index) => {
        const date = new Date(payment.timestamp).toLocaleDateString();
        message += `${index + 1}. ${payment.merchant} - $${payment.amount}\n`;
        message += `   📅 ${date} | 🏷️ ${payment.category}\n`;
        message += `   💳 ${payment.network} | ${payment.status}\n\n`;
      });

      await this.bot.sendMessage(chatId, message);
    } catch (error) {
      console.error('Error getting payment history:', error);
      await this.bot.sendMessage(chatId, "❌ Error retrieving payment history.");
    }
  }

  async handlePaymentStats(msg) {
    const chatId = msg.chat.id;
    const userId = msg.from.id.toString();

    try {
      const stats = paymentHistoryService.getPaymentStats(userId, 30);
      
      let message = `📊 Payment Statistics (${stats.period}):\n\n`;
      message += `💰 Total Spent: $${stats.totalAmount}\n`;
      message += `📈 Average Payment: $${stats.averageAmount}\n`;
      message += `🔢 Total Payments: ${stats.totalPayments}\n\n`;
      
      if (Object.keys(stats.categories).length > 0) {
        message += `🏷️ Top Categories:\n`;
        const sortedCategories = Object.entries(stats.categories)
          .sort(([,a], [,b]) => b.amount - a.amount)
          .slice(0, 5);
        
        sortedCategories.forEach(([category, data]) => {
          message += `• ${category}: $${data.amount.toFixed(2)} (${data.count} payments)\n`;
        });
      }

      await this.bot.sendMessage(chatId, message);
    } catch (error) {
      console.error('Error getting payment stats:', error);
      await this.bot.sendMessage(chatId, "❌ Error retrieving payment statistics.");
    }
  }

  async handlePaymentInsights(msg) {
    const chatId = msg.chat.id;
    const userId = msg.from.id.toString();

    try {
      const recentPayments = paymentHistoryService.getRecentPayments(userId, 20);
      
      if (recentPayments.length === 0) {
        await this.bot.sendMessage(chatId, "📝 No payment data available for insights.");
        return;
      }

      await this.bot.sendMessage(chatId, "🤖 Generating AI insights...");

      const insights = await this.aiService.generatePaymentInsights(recentPayments);
      
      const message = `🧠 AI Payment Insights:\n\n${insights}`;
      await this.bot.sendMessage(chatId, message);

    } catch (error) {
      console.error('Error generating payment insights:', error);
      await this.bot.sendMessage(chatId, "❌ Error generating payment insights.");
    }
  }

  async handleSetupHelp(msg) {
    const chatId = msg.chat.id;
    
    const CircleSetup = require("../utils/setupCircle.js");
    const setupMessage = `🔧 Setup & Configuration Help\n\n` +
      `If you're experiencing issues with wallet creation or Circle API, here's what you need to know:\n\n` +
      CircleSetup.getApiKeyInstructions() + 
      `\n📝 Entity Secret:\n` +
      `Your Entity Secret should be a 32-byte hex string (64 characters).\n\n` +
      `❓ Common Issues:\n` +
      `• "Malformed API key" - Your API key needs the new format with colons\n` +
      `• "401 Unauthorized" - API key or Entity Secret not properly registered\n` +
      `• "Entity Secret not registered" - Run registration process in Circle Console\n\n` +
      `🛠️ Next Steps:\n` +
      `1. Get properly formatted API key from Circle Console\n` +
      `2. Generate and register Entity Secret\n` +
      `3. Update your bot's environment variables\n` +
      `4. Try /createWallet again\n\n` +
      `💡 This bot uses Circle's latest Developer-Controlled Wallets SDK which requires the new API key format introduced in May 2023.`;
    
    await this.bot.sendMessage(chatId, setupMessage);
  }
}

module.exports = new TelegramService();
