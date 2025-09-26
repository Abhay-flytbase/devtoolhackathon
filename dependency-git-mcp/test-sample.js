// Sample file for testing invisible dependency detection
const express = require('express');
const axios = require('axios');

// API calls that should be detected
app.get('/users', async (req, res) => {
  const users = await fetch('/api/internal/users');
  const external = await axios.get('https://api.github.com/users');

  // Database query that should be detected
  const result = await db.users.find({ active: true });

  // RMQ message that should be detected
  channel.publish('user-exchange', 'user.fetched', { userId: req.params.id });

  // Environment variable that should be detected
  const dbUrl = process.env.DATABASE_URL;

  res.json({ users, external: external.data });
});

// Another API endpoint
app.post('/notifications', (req, res) => {
  // Event emission that should be detected
  eventBus.emit('notification.sent', { type: 'email', userId: req.body.userId });

  // SQL query that should be detected
  const query = "INSERT INTO notifications (user_id, message) VALUES (?, ?)";

  res.json({ success: true });
});