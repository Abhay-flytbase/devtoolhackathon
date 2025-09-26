#!/bin/bash

# E-commerce API Test Suite
# Tests all endpoints in the dependency-git-showcase application

set -e

# Configuration
BASE_URL="https://01k63zs4k4k7w6sr4c9menm0p3.lmapp.run"
HEALTH_URL="$BASE_URL/health"
AUTH_URL="$BASE_URL/auth"
PRODUCTS_URL="$BASE_URL/products"
ORDERS_URL="$BASE_URL/orders"
PAYMENTS_URL="$BASE_URL/payments"

# Test results
TOTAL_TESTS=0
PASSED_TESTS=0
FAILED_TESTS=()

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Helper functions
log_test() {
    echo -e "${YELLOW}[TEST]${NC} $1"
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
}

log_pass() {
    echo -e "${GREEN}[PASS]${NC} $1"
    PASSED_TESTS=$((PASSED_TESTS + 1))
}

log_fail() {
    echo -e "${RED}[FAIL]${NC} $1"
    FAILED_TESTS+=("$1")
}

test_endpoint() {
    local method=$1
    local url=$2
    local data=$3
    local expected_status=$4
    local description=$5

    log_test "$description"

    if [ -n "$data" ]; then
        response=$(curl -s -w "HTTPSTATUS:%{http_code}" -X "$method" -H "Content-Type: application/json" -d "$data" "$url" 2>/dev/null || echo "HTTPSTATUS:000")
    else
        response=$(curl -s -w "HTTPSTATUS:%{http_code}" -X "$method" "$url" 2>/dev/null || echo "HTTPSTATUS:000")
    fi

    status=$(echo "$response" | grep -o "HTTPSTATUS:[0-9]*" | cut -d: -f2)
    body=$(echo "$response" | sed 's/HTTPSTATUS:[0-9]*$//')

    if [ "$status" = "$expected_status" ]; then
        log_pass "$description - Status: $status"
        return 0
    else
        log_fail "$description - Expected: $expected_status, Got: $status, Body: $body"
        return 1
    fi
}

test_authenticated_endpoint() {
    local method=$1
    local url=$2
    local data=$3
    local expected_status=$4
    local description=$5
    local token=$6

    log_test "$description"

    if [ -n "$data" ]; then
        response=$(curl -s -w "HTTPSTATUS:%{http_code}" -X "$method" -H "Content-Type: application/json" -H "Authorization: Bearer $token" -d "$data" "$url" 2>/dev/null || echo "HTTPSTATUS:000")
    else
        response=$(curl -s -w "HTTPSTATUS:%{http_code}" -X "$method" -H "Authorization: Bearer $token" "$url" 2>/dev/null || echo "HTTPSTATUS:000")
    fi

    status=$(echo "$response" | grep -o "HTTPSTATUS:[0-9]*" | cut -d: -f2)
    body=$(echo "$response" | sed 's/HTTPSTATUS:[0-9]*$//')

    if [ "$status" = "$expected_status" ]; then
        log_pass "$description - Status: $status"
        echo "$body"
        return 0
    else
        log_fail "$description - Expected: $expected_status, Got: $status, Body: $body"
        return 1
    fi
}

echo "🚀 Starting E-commerce API Tests"
echo "Base URL: $BASE_URL"
echo "====================================="

# 1. Health Check
test_endpoint "GET" "$HEALTH_URL" "" "200" "Health check endpoint"

# 2. User Registration
REGISTER_DATA='{"email":"test@example.com","password":"password123","name":"Test User"}'
if test_endpoint "POST" "$AUTH_URL/register" "$REGISTER_DATA" "201" "User registration"; then
    echo "Registration successful"
fi

# 3. User Login
LOGIN_DATA='{"email":"test@example.com","password":"password123"}'
if login_response=$(test_authenticated_endpoint "POST" "$AUTH_URL/login" "$LOGIN_DATA" "200" "User login" ""); then
    # Extract token from response
    TOKEN=$(echo "$login_response" | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
    echo "Login successful, token: ${TOKEN:0:20}..."
else
    echo "Login failed, continuing with placeholder token"
    TOKEN="placeholder_token"
fi

# 4. Token Validation
test_authenticated_endpoint "GET" "$AUTH_URL/validate" "" "200" "Token validation" "$TOKEN"

# 5. Product Listing
test_endpoint "GET" "$PRODUCTS_URL" "" "200" "Get all products"

# 6. Product Details (using ID 1)
test_endpoint "GET" "$PRODUCTS_URL/1" "" "200" "Get product details"

# 7. Create Order
ORDER_DATA='{"items":[{"productId":1,"quantity":2}],"shippingAddress":"123 Test St, Test City, TC 12345"}'
if order_response=$(test_authenticated_endpoint "POST" "$ORDERS_URL" "$ORDER_DATA" "201" "Create order" "$TOKEN"); then
    ORDER_ID=$(echo "$order_response" | grep -o '"orderId":[0-9]*' | cut -d: -f2)
    echo "Order created with ID: $ORDER_ID"
else
    ORDER_ID="1"
fi

# 8. Get Order Details
test_authenticated_endpoint "GET" "$ORDERS_URL/$ORDER_ID" "" "200" "Get order details" "$TOKEN"

# 9. Process Payment
PAYMENT_DATA='{"orderId":'$ORDER_ID',"paymentMethod":"stripe","amount":100.00}'
test_authenticated_endpoint "POST" "$PAYMENTS_URL/process" "$PAYMENT_DATA" "200" "Process payment" "$TOKEN"

# 10. Token Refresh
test_authenticated_endpoint "POST" "$AUTH_URL/refresh" "" "200" "Token refresh" "$TOKEN"

# 11. Logout
test_authenticated_endpoint "POST" "$AUTH_URL/logout" "" "200" "User logout" "$TOKEN"

# Test Results Summary
echo ""
echo "====================================="
echo "🧪 TEST RESULTS SUMMARY"
echo "====================================="
echo "Total tests: $TOTAL_TESTS"
echo "Passed: $PASSED_TESTS"
echo "Failed: $((TOTAL_TESTS - PASSED_TESTS))"

if [ $PASSED_TESTS -eq $TOTAL_TESTS ]; then
    echo -e "${GREEN}✅ All tests passed!${NC}"
    SUCCESS_RATE=100
else
    echo -e "${RED}❌ Some tests failed:${NC}"
    for failed_test in "${FAILED_TESTS[@]}"; do
        echo -e "${RED}  - $failed_test${NC}"
    done
    SUCCESS_RATE=$((PASSED_TESTS * 100 / TOTAL_TESTS))
fi

echo "Success rate: $SUCCESS_RATE%"

# Exit with appropriate code
if [ $SUCCESS_RATE -eq 100 ]; then
    exit 0
else
    exit 1
fi