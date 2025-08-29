const { 
  generateEntitySecret, 
  generateEntitySecretCiphertext,
  registerEntitySecretCiphertext 
} = require('@circle-fin/developer-controlled-wallets');

/**
 * Setup utility for Circle API configuration
 * This helps with Entity Secret generation and registration
 */
class CircleSetup {
  
  /**
   * Generate a new Entity Secret
   * @returns {string} 32-byte hex string
   */
  static generateEntitySecret() {
    // Generate 32 random bytes and convert to hex
    const crypto = require('crypto');
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Register Entity Secret with Circle
   * @param {string} apiKey - Circle API key in new format
   * @param {string} entitySecret - Generated entity secret
   */
  static async registerEntitySecret(apiKey, entitySecret) {
    try {
      console.log('Registering Entity Secret with Circle...');
      
      // Use SDK method to register (handles encryption automatically)
      await registerEntitySecretCiphertext({
        apiKey: apiKey,
        entitySecret: entitySecret
      });
      
      console.log('✅ Entity Secret registered successfully!');
      return true;
    } catch (error) {
      console.error('❌ Error registering Entity Secret:', error.message);
      throw error;
    }
  }

  /**
   * Validate API key format
   * @param {string} apiKey - API key to validate
   * @returns {boolean} True if valid format
   */
  static validateApiKeyFormat(apiKey) {
    if (!apiKey) return false;
    
    const parts = apiKey.split(':');
    if (parts.length !== 3) return false;
    
    const [environment, keyId, keySecret] = parts;
    
    // Check environment prefix (should be TEST_API_KEY or LIVE_API_KEY)
    if (!environment.endsWith('_API_KEY')) return false;
    
    // Check if keyId and keySecret have reasonable lengths (more flexible)
    if (keyId.length < 8 || keySecret.length < 8) return false;
    
    return true;
  }

  /**
   * Format instructions for API key
   */
  static getApiKeyInstructions() {
    return `
🔑 Circle API Key Format:

Your Circle API key should be in this format:
TEST_API_KEY:your_key_id:your_key_secret

For example:
TEST_API_KEY:ebb3ad72232624921abc4b162148bb84:019ef3358ef9cd6d08fc32csfe89a68d

This format applies to API keys generated after May 2023.

📋 To get your API key:
1. Go to Circle Console (console.circle.com)
2. Navigate to Developer Settings
3. Create a new API key
4. Copy the full key including all three parts separated by colons

💡 Make sure to use TEST_API_KEY for sandbox/testing environment.
`;
  }
}

module.exports = CircleSetup;