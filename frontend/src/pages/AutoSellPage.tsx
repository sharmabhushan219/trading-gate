import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import LogoutIcon from '@mui/icons-material/Logout'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
import AddIcon from '@mui/icons-material/Add'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import {
  getAutoSellRules,
  createAutoSellRule,
  updateAutoSellRule,
  deleteAutoSellRule,
  type PositionAutoSellRule,
} from '../services/gateApi'
import { safeToFixed } from '../utils/formatters'

const pageShellSx = {
  minHeight: '100vh',
  px: { xs: 2, md: 3.5 },
  py: { xs: 2.5, md: 3.5 },
  background:
    'radial-gradient(circle at top left, rgba(59,130,246,0.16), transparent 28%), radial-gradient(circle at top right, rgba(34,197,94,0.12), transparent 30%), linear-gradient(180deg, #070d18 0%, #0b1220 100%)',
}

const panelSx = {
  p: 2.5,
  borderRadius: 4,
  border: '1px solid rgba(148, 163, 184, 0.14)',
  background: 'linear-gradient(180deg, rgba(15,23,42,0.92), rgba(15,23,42,0.66))',
}

const toneFor = (value: number) => (value >= 0 ? '#34d399' : '#f87171')

const AutoSellPage = () => {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const [openDialog, setOpenDialog] = useState(false)
  const [editingRule, setEditingRule] = useState<PositionAutoSellRule | null>(null)
  const [formData, setFormData] = useState({
    symbol: '',
    name: '',
    quantity: 0,
    currentPrice: 0,
    stopLoss: 0,
    target: 0,
  })

  const rulesQuery = useQuery({
    queryKey: ['auto-sell-rules'],
    queryFn: () => getAutoSellRules(),
  })

  const createMutation = useMutation({
    mutationFn: (data: typeof formData) =>
      createAutoSellRule(
        data.symbol,
        data.name,
        data.quantity,
        data.currentPrice,
        data.stopLoss,
        data.target
      ),
    onSuccess: () => {
      rulesQuery.refetch()
      setOpenDialog(false)
      resetForm()
    },
  })

  const updateMutation = useMutation({
    mutationFn: (data: { ruleId: string; updates: any }) =>
      updateAutoSellRule(data.ruleId, data.updates),
    onSuccess: () => {
      rulesQuery.refetch()
      setOpenDialog(false)
      setEditingRule(null)
      resetForm()
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (ruleId: string) => deleteAutoSellRule(ruleId),
    onSuccess: () => {
      rulesQuery.refetch()
    },
  })

  const resetForm = () => {
    setFormData({
      symbol: '',
      name: '',
      quantity: 0,
      currentPrice: 0,
      stopLoss: 0,
      target: 0,
    })
  }

  const handleOpenDialog = (rule?: PositionAutoSellRule) => {
    if (rule) {
      setEditingRule(rule)
      setFormData({
        symbol: rule.symbol,
        name: rule.name,
        quantity: rule.quantity,
        currentPrice: rule.currentPrice,
        stopLoss: rule.stopLoss,
        target: rule.target,
      })
    } else {
      resetForm()
    }
    setOpenDialog(true)
  }

  const handleCloseDialog = () => {
    setOpenDialog(false)
    setEditingRule(null)
    resetForm()
  }

  const handleSave = () => {
    if (editingRule) {
      updateMutation.mutate({
        ruleId: editingRule.id,
        updates: {
          stopLoss: formData.stopLoss,
          target: formData.target,
          quantity: formData.quantity,
        },
      })
    } else {
      createMutation.mutate(formData)
    }
  }

  const rules = rulesQuery.data?.data || []
  const activeRules = rules.filter((r) => r.enabled && !r.triggered)
  const triggeredRules = rules.filter((r) => r.triggered)

  if (rulesQuery.isLoading) {
    return (
      <Box sx={pageShellSx}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 3 }}>
          <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate('/portfolio')} sx={{ color: '#7dd3fc', borderColor: 'rgba(125,211,252,0.4)' }}>
            Back
          </Button>
          <Button variant="outlined" startIcon={<LogoutIcon />} onClick={logout} sx={{ color: '#fda4af', borderColor: 'rgba(251,113,133,0.36)' }}>
            Logout
          </Button>
        </Box>
        <Box sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}>
          <CircularProgress />
        </Box>
      </Box>
    )
  }

  return (
    <Box sx={pageShellSx}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 3, alignItems: 'flex-start' }}>
        <Box>
          <Typography variant="overline" sx={{ color: '#60a5fa', letterSpacing: '0.18em', fontWeight: 700 }}>
            RISK MANAGEMENT
          </Typography>
          <Typography variant="h3" fontWeight={900} sx={{ letterSpacing: '-0.04em', lineHeight: 1 }}>
            Auto-Sell Rules
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Automatically sell when stop loss or target is hit
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap', alignItems: 'center' }}>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => handleOpenDialog()}
            sx={{
              background: 'linear-gradient(135deg, #34d399 0%, #10b981 100%)',
              color: '#000',
              fontWeight: 700,
            }}
          >
            New Rule
          </Button>
          <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate('/portfolio')} sx={{ color: '#7dd3fc', borderColor: 'rgba(125,211,252,0.4)' }}>
            Back
          </Button>
          <Button variant="outlined" startIcon={<LogoutIcon />} onClick={logout} sx={{ color: '#fda4af', borderColor: 'rgba(251,113,133,0.36)' }}>
            Logout
          </Button>
        </Box>
      </Box>

      {/* Summary Cards */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', lg: '1fr 1fr 1fr' }, gap: 2, mb: 3 }}>
        <Paper sx={panelSx}>
          <Typography variant="caption" color="text.secondary">
            Active Rules
          </Typography>
          <Typography variant="h4" fontWeight={800} sx={{ color: '#34d399', mt: 1 }}>
            {activeRules.length}
          </Typography>
        </Paper>
        <Paper sx={panelSx}>
          <Typography variant="caption" color="text.secondary">
            Triggered (Executed)
          </Typography>
          <Typography variant="h4" fontWeight={800} sx={{ color: '#fbbf24', mt: 1 }}>
            {triggeredRules.length}
          </Typography>
        </Paper>
        <Paper sx={panelSx}>
          <Typography variant="caption" color="text.secondary">
            Total Rules
          </Typography>
          <Typography variant="h4" fontWeight={800} sx={{ color: '#60a5fa', mt: 1 }}>
            {rules.length}
          </Typography>
        </Paper>
      </Box>

      {/* Active Rules Table */}
      <Paper sx={panelSx}>
        <Typography variant="h6" fontWeight={800} sx={{ mb: 2 }}>
          Active Rules
        </Typography>
        {activeRules.length === 0 ? (
          <Alert severity="info">No active rules. Create one to get started.</Alert>
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow sx={{ '& th': { borderColor: 'rgba(148,163,184,0.14)', color: '#cbd5e1' } }}>
                  <TableCell>Symbol</TableCell>
                  <TableCell align="right">Qty</TableCell>
                  <TableCell align="right">Current</TableCell>
                  <TableCell align="right">Stop Loss</TableCell>
                  <TableCell align="right">Target</TableCell>
                  <TableCell align="center">Status</TableCell>
                  <TableCell align="center">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {activeRules.map((rule) => (
                  <TableRow
                    key={rule.id}
                    sx={{
                      '& td': { borderColor: 'rgba(148,163,184,0.14)' },
                      '&:hover': { bgcolor: 'rgba(15,23,42,0.6)' },
                    }}
                  >
                    <TableCell>
                      <Typography variant="body2" fontWeight={700}>
                        {rule.symbol}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {rule.name}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">{rule.quantity}</TableCell>
                    <TableCell align="right" sx={{ color: '#cbd5e1' }}>
                      {safeToFixed(rule.currentPrice)}
                    </TableCell>
                    <TableCell align="right" sx={{ color: '#f87171' }}>
                      {safeToFixed(rule.stopLoss)}
                    </TableCell>
                    <TableCell align="right" sx={{ color: '#34d399' }}>
                      {safeToFixed(rule.target)}
                    </TableCell>
                    <TableCell align="center">
                      <Chip
                        size="small"
                        label="Active"
                        sx={{ bgcolor: 'rgba(52,211,153,0.2)', color: '#34d399', height: 24 }}
                      />
                    </TableCell>
                    <TableCell align="center">
                      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
                        <Button
                          size="small"
                          startIcon={<EditIcon />}
                          onClick={() => handleOpenDialog(rule)}
                          sx={{ color: '#60a5fa' }}
                        >
                          Edit
                        </Button>
                        <Button
                          size="small"
                          startIcon={<DeleteIcon />}
                          onClick={() => deleteMutation.mutate(rule.id)}
                          disabled={deleteMutation.isPending}
                          sx={{ color: '#f87171' }}
                        >
                          Delete
                        </Button>
                      </Box>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      {/* Triggered Rules Table */}
      {triggeredRules.length > 0 && (
        <Paper sx={{ ...panelSx, mt: 3 }}>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 2 }}>
            Triggered Rules (History)
          </Typography>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ '& th': { borderColor: 'rgba(148,163,184,0.14)', color: '#cbd5e1' } }}>
                  <TableCell>Symbol</TableCell>
                  <TableCell align="right">Qty</TableCell>
                  <TableCell>Trigger</TableCell>
                  <TableCell align="right">Executed @ </TableCell>
                  <TableCell>Executed At</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {triggeredRules.map((rule) => (
                  <TableRow
                    key={rule.id}
                    sx={{
                      '& td': { borderColor: 'rgba(148,163,184,0.14)' },
                      opacity: 0.7,
                    }}
                  >
                    <TableCell>{rule.symbol}</TableCell>
                    <TableCell align="right">{rule.quantity}</TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={rule.triggerReason || 'N/A'}
                        sx={{
                          bgcolor:
                            rule.triggerReason === 'STOP_LOSS'
                              ? 'rgba(248,113,113,0.2)'
                              : 'rgba(52,211,153,0.2)',
                          color: rule.triggerReason === 'STOP_LOSS' ? '#f87171' : '#34d399',
                          height: 24,
                        }}
                      />
                    </TableCell>
                    <TableCell align="right" sx={{ color: toneFor((rule.executedPrice || 0) - rule.currentPrice) }}>
                      {rule.executedPrice ? safeToFixed(rule.executedPrice) : 'N/A'}
                    </TableCell>
                    <TableCell sx={{ color: '#cbd5e1', fontSize: '0.85rem' }}>
                      {rule.executedAt
                        ? new Date(rule.executedAt).toLocaleString('en-IN')
                        : 'N/A'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {/* Create/Edit Dialog */}
      <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="sm" fullWidth>
        <DialogTitle>
          {editingRule ? 'Edit Auto-Sell Rule' : 'Create Auto-Sell Rule'}
        </DialogTitle>
        <DialogContent sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
          {!editingRule && (
            <>
              <TextField
                label="Symbol"
                value={formData.symbol}
                onChange={(e) => setFormData({ ...formData, symbol: e.target.value.toUpperCase() })}
                placeholder="e.g., RELIANCE"
                fullWidth
              />
              <TextField
                label="Company Name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                fullWidth
              />
              <TextField
                label="Quantity"
                type="number"
                value={formData.quantity}
                onChange={(e) => setFormData({ ...formData, quantity: parseInt(e.target.value) })}
                fullWidth
              />
              <TextField
                label="Current Price"
                type="number"
                value={formData.currentPrice}
                onChange={(e) => setFormData({ ...formData, currentPrice: parseFloat(e.target.value) })}
                fullWidth
                inputProps={{ step: '0.05' }}
              />
            </>
          )}
          <TextField
            label="Stop Loss"
            type="number"
            value={formData.stopLoss}
            onChange={(e) => setFormData({ ...formData, stopLoss: parseFloat(e.target.value) })}
            fullWidth
            helperText="Price at which to sell if market goes down"
            inputProps={{ step: '0.05', style: { color: '#f87171' } }}
          />
          <TextField
            label="Target"
            type="number"
            value={formData.target}
            onChange={(e) => setFormData({ ...formData, target: parseFloat(e.target.value) })}
            fullWidth
            helperText="Price at which to sell for profit"
            inputProps={{ step: '0.05', style: { color: '#34d399' } }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>Cancel</Button>
          <Button
            onClick={handleSave}
            variant="contained"
            disabled={
              createMutation.isPending ||
              updateMutation.isPending ||
              !formData.stopLoss ||
              !formData.target
            }
            sx={{
              background: 'linear-gradient(135deg, #34d399 0%, #10b981 100%)',
              color: '#000',
              fontWeight: 700,
            }}
          >
            {editingRule ? 'Update' : 'Create'} Rule
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default AutoSellPage
