const express = require('express');
const { Vonage } = require('vonage');
require('dotenv').config();

const app = express();
app.use(express.json());

// Initialize Vonage client
const vonage = new Vonage({
  apiKey: process.env.VONAGE_API_KEY,
  apiSecret: process.env.VONAGE_API_SECRET,
});

// Store contractor data (in production, use a database)
const contractors = {
  '1234567890': { // Vonage phone number
    name: 'ABC Roofing',
    bookingLink: 'https://calendly.com/abc-roofing/consultation',
    apiKey: process.env.VONAGE_API_KEY,
    apiSecret: process.env.VONAGE_API_SECRET,
  },
};

// Log all calls and SMS
const logs = [];

// Webhook endpoint - Vonage sends voicemail data here
app.post('/webhook/voicemail', (req, res) => {
  const { from, to, uuid, messageUuid, recordingUrl } = req.body;

  console.log(`📞 Voicemail received from ${from} to ${to}`);
  console.log(`Recording: ${recordingUrl}`);

  // Find the contractor
  const contractor = contractors[to];
  if (!contractor) {
    console.log('❌ Contractor not found');
    return res.status(404).json({ error: 'Contractor not found' });
  }

  // Send SMS with booking link
  sendBookingLink(from, contractor);

  // Log it
  logs.push({
    timestamp: new Date().toISOString(),
    incomingCall: from,
    voicemailReceived: true,
    smsSent: true,
    contractor: contractor.name,
  });

  res.json({ success: true, message: 'SMS sent to caller' });
});

// Function to send SMS with booking link
async function sendBookingLink(callerPhone, contractor) {
  try {
    const message = `Hi! We got your call. Book your appointment here: ${contractor.bookingLink} or call us back.`;

    const vonageClient = new Vonage({
      apiKey: contractor.apiKey,
      apiSecret: contractor.apiSecret,
    });

    vonageClient.sms.send(
      {
        to: callerPhone,
        from: 'BookingBot',
        text: message,
      },
      (err, responseData) => {
        if (err) {
          console.log('❌ SMS failed:', err);
        } else {
          if (responseData.messages[0]['status'] === '0') {
            console.log(`✅ SMS sent to ${callerPhone}`);
          } else {
            console.log(`❌ SMS failed with error: ${responseData.messages[0]['error-text']}`);
          }
        }
      }
    );
  } catch (error) {
    console.error('Error sending SMS:', error);
  }
}

// Dashboard endpoint - see all activity
app.get('/dashboard', (req, res) => {
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Booking Automation Dashboard</title>
      <style>
        body { font-family: Arial; margin: 20px; background: #f5f5f5; }
        .container { max-width: 800px; margin: 0 auto; background: white; padding: 20px; border-radius: 8px; }
        h1 { color: #333; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th, td { padding: 12px; text-align: left; border-bottom: 1px solid #ddd; }
        th { background: #4CAF50; color: white; }
        tr:hover { background: #f5f5f5; }
        .stat { display: inline-block; margin: 10px 20px 10px 0; padding: 15px; background: #e8f5e9; border-radius: 8px; }
        .stat-number { font-size: 24px; font-weight: bold; color: #4CAF50; }
        .stat-label { color: #666; font-size: 12px; }
      </style>
    </head>
    <body>
      <div class="container">
        <h1>📱 Booking Automation Dashboard</h1>
        
        <div>
          <div class="stat">
            <div class="stat-number">${logs.length}</div>
            <div class="stat-label">Total Voicemails</div>
          </div>
          <div class="stat">
            <div class="stat-number">${logs.filter(l => l.smsSent).length}</div>
            <div class="stat-label">SMS Sent</div>
          </div>
        </div>

        <h2>Recent Activity</h2>
        <table>
          <tr>
            <th>Time</th>
            <th>Caller</th>
            <th>Contractor</th>
            <th>Status</th>
          </tr>
          ${logs
            .reverse()
            .slice(0, 20)
            .map(
              (log) => `
            <tr>
              <td>${new Date(log.timestamp).toLocaleString()}</td>
              <td>${log.incomingCall}</td>
              <td>${log.contractor}</td>
              <td>${log.smsSent ? '✅ SMS Sent' : '❌ Failed'}</td>
            </tr>
          `
            )
            .join('')}
        </table>
      </div>
    </body>
    </html>
  `;

  res.send(html);
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📊 Dashboard: http://localhost:${PORT}/dashboard`);
  console.log(`🪝 Webhook: http://localhost:${PORT}/webhook/voicemail`);
});
