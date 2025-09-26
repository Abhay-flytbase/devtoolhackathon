import React, { useState } from 'react';
import './App.css';

const API_BASE = 'https://01k63zs4k4k7w6sr4c9menm0p3.lmapp.run';

interface TestResult {
  endpoint: string;
  method: string;
  status: number;
  response: any;
  error?: string;
  timestamp: string;
}

interface User {
  id: number;
  email: string;
  name: string;
  role: string;
}

interface Product {
  id: number;
  name: string;
  price: number;
  description: string;
}

function App() {
  const [testResults, setTestResults] = useState<TestResult[]>([]);
  const [authToken, setAuthToken] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const addTestResult = (result: TestResult) => {
    setTestResults(prev => [result, ...prev].slice(0, 20)); // Keep last 20 results
  };

  const apiCall = async (endpoint: string, method: string = 'GET', body?: any, useAuth: boolean = false) => {
    setIsLoading(true);
    const url = `${API_BASE}${endpoint}`;
    const headers: any = {
      'Content-Type': 'application/json',
    };

    if (useAuth && authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }

    try {
      const response = await fetch(url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });

      const responseText = await response.text();
      let responseData;
      try {
        responseData = JSON.parse(responseText);
      } catch {
        responseData = responseText;
      }

      const result: TestResult = {
        endpoint,
        method,
        status: response.status,
        response: responseData,
        timestamp: new Date().toISOString(),
      };

      addTestResult(result);
      return { success: response.ok, data: responseData, status: response.status };
    } catch (error) {
      const result: TestResult = {
        endpoint,
        method,
        status: 0,
        response: null,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      };
      addTestResult(result);
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    } finally {
      setIsLoading(false);
    }
  };

  // Test Functions
  const testHealth = () => apiCall('/health');

  const testRegister = async () => {
    const userData = {
      email: 'test@example.com',
      password: 'password123',
      name: 'Test User'
    };
    return apiCall('/auth/register', 'POST', userData);
  };

  const testLogin = async () => {
    const loginData = {
      email: 'test@example.com',
      password: 'password123'
    };
    const result = await apiCall('/auth/login', 'POST', loginData);
    if (result.success && result.data.token) {
      setAuthToken(result.data.token);
      setCurrentUser(result.data.user);
    }
    return result;
  };

  const testValidateToken = () => apiCall('/auth/validate', 'GET', null, true);

  const testGetProducts = async () => {
    const result = await apiCall('/products');
    if (result.success && result.data.products) {
      setProducts(result.data.products);
    }
    return result;
  };

  const testGetProduct = () => apiCall('/products/1');

  const testCreateOrder = () => {
    const orderData = {
      items: [{ productId: 1, quantity: 2 }],
      shippingAddress: '123 Test St, Test City, TC 12345'
    };
    return apiCall('/orders', 'POST', orderData, true);
  };

  const testProcessPayment = () => {
    const paymentData = {
      orderId: 1,
      paymentMethod: 'stripe',
      amount: 100.00
    };
    return apiCall('/payments/process', 'POST', paymentData, true);
  };

  const runAllTests = async () => {
    const tests = [
      { name: 'Health Check', fn: testHealth },
      { name: 'User Registration', fn: testRegister },
      { name: 'User Login', fn: testLogin },
      { name: 'Token Validation', fn: testValidateToken },
      { name: 'Get Products', fn: testGetProducts },
      { name: 'Get Product Details', fn: testGetProduct },
      { name: 'Create Order', fn: testCreateOrder },
      { name: 'Process Payment', fn: testProcessPayment },
    ];

    for (const test of tests) {
      console.log(`Running ${test.name}...`);
      await test.fn();
      await new Promise(resolve => setTimeout(resolve, 500)); // Small delay between tests
    }
  };

  const clearResults = () => setTestResults([]);

  return (
    <div className="App">
      <header className="App-header">
        <h1>🛒 E-commerce API Tester</h1>
        <p>Backend Testing Interface for DependencyGit Demo</p>
      </header>

      <div className="container">
        {/* Authentication Status */}
        <div className="auth-status">
          <h3>🔐 Authentication Status</h3>
          {currentUser ? (
            <div className="user-info">
              <p>✅ Logged in as: <strong>{currentUser.name}</strong> ({currentUser.email})</p>
              <p>Role: {currentUser.role}</p>
              <p>Token: {authToken.substring(0, 20)}...</p>
            </div>
          ) : (
            <p>❌ Not authenticated</p>
          )}
        </div>

        {/* Quick Actions */}
        <div className="actions">
          <h3>🚀 Quick Actions</h3>
          <div className="button-grid">
            <button onClick={testHealth} disabled={isLoading}>Health Check</button>
            <button onClick={testRegister} disabled={isLoading}>Register User</button>
            <button onClick={testLogin} disabled={isLoading}>Login</button>
            <button onClick={testValidateToken} disabled={isLoading}>Validate Token</button>
            <button onClick={testGetProducts} disabled={isLoading}>Get Products</button>
            <button onClick={testGetProduct} disabled={isLoading}>Get Product #1</button>
            <button onClick={testCreateOrder} disabled={isLoading}>Create Order</button>
            <button onClick={testProcessPayment} disabled={isLoading}>Process Payment</button>
          </div>
          <div className="action-buttons">
            <button onClick={runAllTests} disabled={isLoading} className="run-all">
              {isLoading ? '⏳ Running...' : '🧪 Run All Tests'}
            </button>
            <button onClick={clearResults} className="clear">🗑️ Clear Results</button>
          </div>
        </div>

        {/* DependencyGit Demo Section */}
        <div className="dependency-demo">
          <h3>🔗 DependencyGit Demo Workflow</h3>
          <div className="demo-info">
            <p><strong>Story:</strong> Modify code and use DependencyGit to analyze cascading failures</p>
            <ol>
              <li>🧪 Run tests to see current state</li>
              <li>🔧 Make a code change that introduces a bug</li>
              <li>🔍 Use DependencyGit to analyze impact: <code>dep_blame</code>, <code>dep_impact</code></li>
              <li>🤖 Use <code>claude_fix_with_context</code> to fix with dependency awareness</li>
              <li>✅ Verify fix doesn't break other components</li>
            </ol>
            <div className="demo-commands">
              <h4>🛠️ DependencyGit Commands:</h4>
              <code>dep_blame auth-service/index.ts</code> - Find what depends on auth<br/>
              <code>dep_impact payment-service/</code> - Analyze payment service impact<br/>
              <code>claude_fix_with_context bug.md</code> - AI fix with dependency context
            </div>
          </div>
        </div>

        {/* Products Display */}
        {products.length > 0 && (
          <div className="products">
            <h3>📦 Products</h3>
            <div className="product-grid">
              {products.map(product => (
                <div key={product.id} className="product-card">
                  <h4>{product.name}</h4>
                  <p>${product.price}</p>
                  <p>{product.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Test Results */}
        <div className="results">
          <h3>📊 Test Results ({testResults.length})</h3>
          <div className="results-container">
            {testResults.map((result, index) => (
              <div key={index} className={`result ${result.status >= 200 && result.status < 300 ? 'success' : 'error'}`}>
                <div className="result-header">
                  <span className="method">{result.method}</span>
                  <span className="endpoint">{result.endpoint}</span>
                  <span className="status">{result.status || 'ERROR'}</span>
                  <span className="time">{new Date(result.timestamp).toLocaleTimeString()}</span>
                </div>
                <div className="result-body">
                  {result.error ? (
                    <div className="error-text">❌ {result.error}</div>
                  ) : (
                    <pre>{JSON.stringify(result.response, null, 2)}</pre>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
