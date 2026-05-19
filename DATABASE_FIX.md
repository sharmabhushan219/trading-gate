# Database Deployment Fix - UNIQUE KEY Constraint Error

## Problem
**Error**: `parent: Error: can't change column constraint (UNIQUE KEY)`

The deployment failed during database synchronization because Sequelize's `alter: true` option tried to modify existing UNIQUE KEY constraints, which MySQL doesn't support directly.

## Root Cause
- **File**: `backend/src/lib/database.ts` line 67
- **Issue**: `sequelize.sync({ alter: true })` automatically tries to modify table schemas
- **MySQL Limitation**: MySQL cannot directly modify UNIQUE KEY constraints; they must be dropped and recreated
- **Affected Fields**: 
  - `users.username` (UNIQUE)
  - `market_news.linkHash` (UNIQUE)

## Solution Implemented ✅

Changed the database sync strategy from auto-alter to safe-sync:

```typescript
// OLD (problematic):
await sequelize.sync({ alter: true });

// NEW (safe):
try {
  await sequelize.sync({ alter: false });
} catch (error: any) {
  if (error?.message?.includes?.('ER_NO_SUCH_TABLE')) {
    await sequelize.sync({ force: false, alter: false });
  } else {
    throw error;
  }
}
```

## What Changed
- **alter: false** prevents automatic schema modifications
- **No force: true** means existing data is preserved
- **Error handling** for new deployments when tables don't exist yet
- **Safe for production** - requires explicit migrations for schema changes

## For Existing Databases

If your database already has the conflicting schema, you have two options:

### Option 1: Manual Fix (Recommended for Production)
Drop and recreate the UNIQUE constraints:

```sql
-- For users table
ALTER TABLE users DROP INDEX username;
ALTER TABLE users ADD UNIQUE KEY `username` (`username`);

-- For market_news table  
ALTER TABLE market_news DROP INDEX linkHash;
ALTER TABLE market_news ADD UNIQUE KEY `linkHash` (`linkHash`);
```

### Option 2: Fresh Database
Delete the database and let the app create a fresh schema:

```sql
DROP DATABASE trade_gate;
-- Restart the application - it will recreate the database
```

## Migration Moving Forward

For any future schema changes, use Sequelize migrations instead of auto-sync:

```bash
# Create a migration
npx sequelize-cli migration:generate --name add-new-column

# Run migrations
npx sequelize-cli db:migrate

# Revert migrations
npx sequelize-cli db:migrate:undo
```

## Files Changed
- `backend/src/lib/database.ts` - Changed sync strategy
- `backend/build/backend/lib/database.js` - Auto-generated compiled version

## Next Steps
1. ✅ Rebuild backend: `npm run build` (already done)
2. Deploy the updated backend
3. If deployment still fails with UNIQUE constraint error, run the manual SQL fixes above
4. Monitor logs for any schema-related errors

## Testing
After deployment, verify:
- Database connects successfully
- Users table is accessible
- Market news data loads without errors
- No UNIQUE constraint violations in logs
