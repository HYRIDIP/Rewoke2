const QRCode = require('qr-image');

const generateQR = (text, options = {}) => {
  try {
    const qr = QRCode.imageSync(text, {
      type: 'png',
      size: options.size || 10,
      margin: options.margin || 2,
      ec_level: options.ec_level || 'M'
    });
    
    return qr.toString('base64');
  } catch (error) {
    throw new Error(`QR generation failed: ${error.message}`);
  }
};

module.exports = generateQR;