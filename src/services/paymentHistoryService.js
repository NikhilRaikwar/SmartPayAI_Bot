const fs = require('fs');
const path = require('path');

/**
 * PaymentHistoryService handles storage and retrieval of payment history
 */
class PaymentHistoryService {
  constructor() {
    this.dataDir = path.join(__dirname, '../../data');
    this.paymentsFile = path.join(this.dataDir, 'payments.json');
    this.ensureDataDirectory();
  }

  /**
   * Ensure data directory exists
   */
  ensureDataDirectory() {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
    if (!fs.existsSync(this.paymentsFile)) {
      fs.writeFileSync(this.paymentsFile, JSON.stringify({}));
    }
  }

  /**
   * Save a payment record
   * @param {string} userId - User ID
   * @param {Object} paymentData - Payment information
   */
  savePayment(userId, paymentData) {
    try {
      const payments = this.getAllPayments();
      if (!payments[userId]) {
        payments[userId] = [];
      }
      
      const payment = {
        id: Date.now().toString(),
        timestamp: new Date().toISOString(),
        ...paymentData
      };
      
      payments[userId].push(payment);
      fs.writeFileSync(this.paymentsFile, JSON.stringify(payments, null, 2));
      return payment;
    } catch (error) {
      console.error('Error saving payment:', error);
      throw error;
    }
  }

  /**
   * Get all payments for all users
   * @returns {Object} All payments data
   */
  getAllPayments() {
    try {
      if (fs.existsSync(this.paymentsFile)) {
        const data = fs.readFileSync(this.paymentsFile, 'utf8');
        return JSON.parse(data);
      }
      return {};
    } catch (error) {
      console.error('Error reading payments file:', error);
      return {};
    }
  }

  /**
   * Get payments for a specific user
   * @param {string} userId - User ID
   * @returns {Array} User's payment history
   */
  getUserPayments(userId) {
    const allPayments = this.getAllPayments();
    return allPayments[userId] || [];
  }

  /**
   * Get recent payments for a user
   * @param {string} userId - User ID
   * @param {number} limit - Number of recent payments to return
   * @returns {Array} Recent payment history
   */
  getRecentPayments(userId, limit = 10) {
    const userPayments = this.getUserPayments(userId);
    return userPayments
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, limit);
  }

  /**
   * Get payments by category for a user
   * @param {string} userId - User ID
   * @param {string} category - Payment category
   * @returns {Array} Payments in the specified category
   */
  getPaymentsByCategory(userId, category) {
    const userPayments = this.getUserPayments(userId);
    return userPayments.filter(payment => 
      payment.category && payment.category.toLowerCase() === category.toLowerCase()
    );
  }

  /**
   * Get payment statistics for a user
   * @param {string} userId - User ID
   * @param {number} days - Number of days to look back (default: 30)
   * @returns {Object} Payment statistics
   */
  getPaymentStats(userId, days = 30) {
    const userPayments = this.getUserPayments(userId);
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    const recentPayments = userPayments.filter(payment => 
      new Date(payment.timestamp) >= cutoffDate
    );

    const totalAmount = recentPayments.reduce((sum, payment) => 
      sum + parseFloat(payment.amount || 0), 0
    );

    const categories = {};
    recentPayments.forEach(payment => {
      const category = payment.category || 'Uncategorized';
      if (!categories[category]) {
        categories[category] = { count: 0, amount: 0 };
      }
      categories[category].count++;
      categories[category].amount += parseFloat(payment.amount || 0);
    });

    return {
      totalPayments: recentPayments.length,
      totalAmount: totalAmount.toFixed(2),
      averageAmount: recentPayments.length > 0 ? (totalAmount / recentPayments.length).toFixed(2) : '0',
      categories,
      period: `${days} days`
    };
  }

  /**
   * Update payment status
   * @param {string} userId - User ID
   * @param {string} paymentId - Payment ID
   * @param {string} status - New status
   */
  updatePaymentStatus(userId, paymentId, status) {
    try {
      const payments = this.getAllPayments();
      if (payments[userId]) {
        const payment = payments[userId].find(p => p.id === paymentId);
        if (payment) {
          payment.status = status;
          payment.updatedAt = new Date().toISOString();
          fs.writeFileSync(this.paymentsFile, JSON.stringify(payments, null, 2));
          return payment;
        }
      }
      throw new Error('Payment not found');
    } catch (error) {
      console.error('Error updating payment status:', error);
      throw error;
    }
  }
}

module.exports = new PaymentHistoryService();