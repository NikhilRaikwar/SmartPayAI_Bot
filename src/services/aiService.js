const OpenAI = require('openai');
const config = require('../config/index.js');

/**
 * AIService class handles AI-powered invoice processing using GPT-4 Vision
 */
class AIService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: config.openai.apiKey,
    });
  }

  /**
   * Process invoice image and extract payment details
   * @param {Buffer} imageBuffer - Invoice image buffer
   * @param {string} mimeType - Image MIME type
   * @returns {Promise<Object>} Extracted invoice data
   */
  async processInvoice(imageBuffer, mimeType) {
    try {
      const base64Image = imageBuffer.toString('base64');
      const imageUrl = `data:${mimeType};base64,${base64Image}`;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `Analyze this invoice/receipt image and extract the following information in JSON format:
                {
                  "merchant_name": "Business/merchant name",
                  "total_amount": "Total amount to pay (number only, no currency symbols)",
                  "currency": "Currency (e.g., USD, EUR)",
                  "invoice_number": "Invoice/receipt number if available",
                  "due_date": "Due date if mentioned (YYYY-MM-DD format)",
                  "description": "Brief description of goods/services",
                  "payment_address": "Crypto wallet address if mentioned (otherwise null)",
                  "category": "Expense category (e.g., office supplies, utilities, food, etc.)",
                  "confidence": "Confidence level from 0-1 for extraction accuracy"
                }
                
                If the image is not an invoice or receipt, return null for all fields except confidence (set to 0).`
              },
              {
                type: "image_url",
                image_url: {
                  url: imageUrl
                }
              }
            ]
          }
        ],
        max_tokens: 500
      });

      const content = response.choices[0].message.content;
      
      // Parse the JSON response
      let invoiceData;
      try {
        invoiceData = JSON.parse(content);
      } catch (parseError) {
        // If JSON parsing fails, try to extract JSON from the response
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          invoiceData = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error('Failed to parse AI response');
        }
      }

      // Validate required fields
      if (!invoiceData.merchant_name || !invoiceData.total_amount || invoiceData.confidence < 0.5) {
        throw new Error('Unable to extract reliable invoice data from image');
      }

      return invoiceData;
    } catch (error) {
      console.error('Error processing invoice:', error);
      throw new Error(`Failed to process invoice: ${error.message}`);
    }
  }

  /**
   * Categorize a payment based on merchant and description
   * @param {string} merchant - Merchant name
   * @param {string} description - Payment description
   * @param {number} amount - Payment amount
   * @returns {Promise<Object>} Categorization result
   */
  async categorizePayment(merchant, description, amount) {
    try {
      const response = await this.openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "user",
            content: `Categorize this payment into a business expense category and provide insights:
            
            Merchant: ${merchant}
            Description: ${description}
            Amount: $${amount}
            
            Respond in JSON format:
            {
              "category": "Primary category (e.g., Office Supplies, Marketing, Travel, Utilities, Software, etc.)",
              "subcategory": "More specific subcategory if applicable",
              "tax_deductible": "likely/unlikely/unknown",
              "business_related": "business/personal/mixed",
              "tags": ["tag1", "tag2"],
              "notes": "Any relevant insights or recommendations"
            }`
          }
        ],
        max_tokens: 300
      });

      const content = response.choices[0].message.content;
      return JSON.parse(content);
    } catch (error) {
      console.error('Error categorizing payment:', error);
      return {
        category: 'Uncategorized',
        subcategory: '',
        tax_deductible: 'unknown',
        business_related: 'unknown',
        tags: [],
        notes: 'Auto-categorization failed'
      };
    }
  }

  /**
   * Generate a summary of payment history with insights
   * @param {Array} payments - Array of payment objects
   * @returns {Promise<string>} Payment insights summary
   */
  async generatePaymentInsights(payments) {
    try {
      const paymentSummary = payments.map(p => 
        `${p.date}: ${p.merchant} - $${p.amount} (${p.category})`
      ).join('\n');

      const response = await this.openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "user",
            content: `Analyze these recent payments and provide business insights:
            
            ${paymentSummary}
            
            Provide a brief summary including:
            - Total spending and trends
            - Top spending categories
            - Any unusual patterns or recommendations
            - Tax-deductible vs personal expenses
            
            Keep it concise and actionable.`
          }
        ],
        max_tokens: 400
      });

      return response.choices[0].message.content;
    } catch (error) {
      console.error('Error generating insights:', error);
      return 'Unable to generate payment insights at this time.';
    }
  }
}

module.exports = AIService;