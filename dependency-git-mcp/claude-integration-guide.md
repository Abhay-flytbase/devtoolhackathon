# 🤖 Claude Integration Guide

## 🔧 Setup Steps

### 1. Start MCP Server
```bash
cd dependency-git-mcp
npm start
```

### 2. Add to Claude Settings

**Claude Desktop Configuration:**
Add this to your Claude MCP configuration file (usually `~/.claude/config.json`):

```json
{
  "mcpServers": {
    "dependency-git": {
      "command": "node",
      "args": ["dist/index.js"],
      "cwd": "/Users/abhaysinghthakur/Desktop/repos/AI/devtools/dependency-git-mcp"
    }
  }
}
```

**Claude Code Configuration:**
If using Claude Code, add to your project's `.claude/config.json`:

```json
{
  "mcpServers": {
    "dependency-git": {
      "command": "node",
      "args": ["dist/index.js"],
      "cwd": "."
    }
  }
}
```

### 3. Restart Claude
Restart Claude to load the new MCP server.

## 🎪 Available MCP Tools

Once connected, Claude will have access to these tools:

### `dep_log` - Show dependency change timeline
```
dep_log(options?: {
  since?: string,
  file?: string,
  author?: string,
  limit?: number,
  oneline?: boolean
})
```

### `dep_blame` - Find bug origins
```
dep_blame(file: string, options?: {
  line?: number,
  bugDescription?: string
})
```

### `dep_status` - Current dependency state
```
dep_status(showInvisible?: boolean)
```

### `dep_impact` - Preview fix impacts
```
dep_impact(
  targetFiles: string[],
  fixDescription: string,
  options?: { preview?: boolean }
)
```

### `claude_fix_with_context` - Safe fixing mode
```
claude_fix_with_context(
  bugDescription: string,
  file?: string,
  riskTolerance?: "low" | "medium" | "high"
)
```

### `discover_invisible_deps` - Find hidden dependencies
```
discover_invisible_deps(
  scanPath: string,
  options?: {
    confidence?: number,
    patterns?: string[]
  }
)
```

## 🎯 Demo Workflow in Claude

Once integrated, you can demonstrate:

### Magic Moment 1: Bug Investigation
```
User: "Help me investigate why users can't login after recent updates"

Claude uses: dep_blame("auth.js", {"line": 45, "bugDescription": "login failure"})

Result: Instant bug archaeology showing JWT rotation issue
```

### Magic Moment 2: Safe Fixing
```
User: "Fix the JWT rotation bug but make sure nothing else breaks"

Claude uses:
1. claude_fix_with_context("JWT rotation breaking sessions", "auth.js", "low")
2. dep_impact(["auth.js", "middleware.js"], "Fix JWT rotation")

Result: Claude gets full dependency context and safety constraints
```

### Magic Moment 3: Invisible Dependencies
```
User: "What hidden dependencies does this project have?"

Claude uses: discover_invisible_deps("./src", {"confidence": 0.8})

Result: Complete mapping of API calls, database queries, message queues
```

## 🛠️ Troubleshooting

### MCP Server Not Connecting
```bash
# Check if server is running
ps aux | grep "node.*index.js"

# Check server logs
npm start

# Test server directly
curl -X POST http://localhost:3000 -d '{"method": "tools/list"}'
```

### Tools Not Appearing in Claude
1. Verify Claude restarted after config change
2. Check Claude's MCP settings panel
3. Ensure file paths are absolute in config
4. Check server is running and accessible

### Database Connection Issues
```bash
# Ensure databases are running
docker ps

# Test connections
node test-db-connection.js

# Restart if needed
./setup-demo.sh
```

## 🎪 Live Demo Script

**For Judges:**

1. **Show Problem:** "Users can't login, help investigate"
2. **Claude Uses MCP:** Watch Claude call `dep_blame` automatically
3. **Show Results:** Instant bug archaeology with dependency context
4. **Safe Fixing:** Claude uses `claude_fix_with_context` for surgical fixes
5. **Proof:** Show live database with real relationships

**Key Points:**
- "First LLM with dependency archaeology powers"
- "Claude knows what NOT to break when fixing bugs"
- "Real databases, real relationships, real safety"

---

**🎯 Result: Claude becomes a dependency-aware debugging expert!**