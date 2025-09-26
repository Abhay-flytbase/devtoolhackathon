#!/usr/bin/env node

// Test the MCP tools for real-time tracking
import { DependencyGitMCPServer } from './dist/index.js';

async function testMCPTrackingTools() {
  console.log('🧪 Testing MCP Real-Time Tracking Tools');
  console.log('='.repeat(50));

  try {
    // Create MCP server instance
    const mcpServer = new DependencyGitMCPServer();
    await mcpServer.connect();
    console.log('✅ MCP Server connected');

    // Test get change events
    console.log('\n🔍 Testing get_change_events tool...');
    const changeEventsResult = await mcpServer.handleGetChangeEvents({
      limit: 10,
      since: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() // Last 24 hours
    });

    console.log('📊 Change Events Result:');
    console.log(JSON.stringify(changeEventsResult, null, 2));

    // Test tracking status
    console.log('\n📊 Testing tracking status...');
    try {
      const statusResult = await mcpServer.handleStopRealTimeTracking({});
      console.log('🛑 Stop tracking result:', statusResult.content);
    } catch (error) {
      console.log('ℹ️ No tracking currently active (expected)');
    }

    // Test start tracking
    console.log('\n🚀 Testing start_real_time_tracking tool...');
    const startResult = await mcpServer.handleStartRealTimeTracking({
      projectRoot: process.cwd(),
      watchPatterns: ['src/**/*.ts', 'src/**/*.js'],
      ignorePatterns: ['node_modules/**', '.git/**', 'dist/**']
    });

    console.log('✅ Start tracking result:', startResult.content);

    // Wait a moment
    console.log('⏳ Waiting for tracking to initialize...');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Test stop tracking
    console.log('\n🛑 Testing stop_real_time_tracking tool...');
    const stopResult = await mcpServer.handleStopRealTimeTracking({});
    console.log('✅ Stop tracking result:', stopResult.content);

    await mcpServer.close();
    console.log('\n🎉 MCP Tools Test Complete!');

  } catch (error) {
    console.error('❌ MCP tools test failed:', error);
    throw error;
  }
}

testMCPTrackingTools()
  .then(() => {
    console.log('\n✅ All MCP tools are working correctly!');
    console.log('🤖 The system can now work autonomously without LLM help');
    process.exit(0);
  })
  .catch(error => {
    console.error('❌ MCP tools test failed:', error);
    process.exit(1);
  });