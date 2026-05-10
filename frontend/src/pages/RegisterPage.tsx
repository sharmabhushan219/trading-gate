import { useState, type FormEvent } from 'react'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  Paper,
  TextField,
  Typography,
  Link,
} from '@mui/material'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { api } from '../services/gateApi'

const RegisterPage = () => {
  const navigate = useNavigate()
  const { status } = useAuth()
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [angelClientId, setAngelClientId] = useState('')
  const [angelPin, setAngelPin] = useState('')
  const [angelTotpSecret, setAngelTotpSecret] = useState('')
  const [angelApiKey, setAngelApiKey] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (status === 'authenticated') {
    return <Navigate to="/" replace />
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage('')
    setIsSubmitting(true)

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.')
      setIsSubmitting(false)
      return
    }

    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.')
      setIsSubmitting(false)
      return
    }

    if (!angelClientId || !angelPin) {
      setErrorMessage('Angel One Client ID and PIN are required.')
      setIsSubmitting(false)
      return
    }

    try {
      await api.post('/api/auth/register', {
        username: username.trim(),
        email: email.trim(),
        password,
        angelClientId: angelClientId.trim(),
        angelPin: angelPin.trim(),
        angelTotpSecret: angelTotpSecret.trim() || undefined,
        angelApiKey: angelApiKey.trim() || undefined,
      })
      // Redirect to login page after successful registration
      navigate('/login', { state: { message: 'Registration successful. Please login.' } })
    } catch (error) {
      if (error && typeof error === 'object' && 'response' in error) {
        setErrorMessage((error as any).response?.data?.message ?? 'Registration failed. Please try again.')
      } else {
        setErrorMessage('Registration failed. Please try again.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        px: 2,
        background:
          'radial-gradient(circle at top, rgba(38,166,154,0.18), transparent 35%), linear-gradient(180deg, #06090f 0%, #0a0a0a 100%)',
      }}
    >
      <Container maxWidth="sm">
        <Paper
          elevation={0}
          sx={{
            p: { xs: 3, sm: 5 },
            borderRadius: 4,
            bgcolor: 'rgba(15,15,15,0.92)',
            border: '1px solid rgba(255,255,255,0.08)',
            backdropFilter: 'blur(14px)',
          }}
        >
          <Typography variant="overline" sx={{ letterSpacing: 3, color: '#26a69a' }}>
            Trade Gate
          </Typography>
          <Typography variant="h4" fontWeight={800} sx={{ mt: 1, mb: 1.5 }}>
            Create Account
          </Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>
            Register to access the trading dashboard, chart view, and journal.
          </Typography>

          {errorMessage && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {errorMessage}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit}>
            <TextField
              fullWidth
              label="Username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              margin="normal"
              autoComplete="username"
              autoFocus
            />
            <TextField
              fullWidth
              label="Email (optional)"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              margin="normal"
              autoComplete="email"
            />
            <TextField
              fullWidth
              label="Password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              margin="normal"
              autoComplete="new-password"
            />
            <TextField
              fullWidth
              label="Confirm Password"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              margin="normal"
              autoComplete="new-password"
            />
            <Typography variant="subtitle2" fontWeight={600} sx={{ mt: 2, mb: 1, color: '#26a69a' }}>
              Angel One Credentials
            </Typography>
            <TextField
              fullWidth
              label="Angel One Client ID"
              value={angelClientId}
              onChange={(event) => setAngelClientId(event.target.value)}
              margin="normal"
              required
              helperText="Your Angel One Client ID"
            />
            <TextField
              fullWidth
              label="Angel One PIN"
              type="password"
              value={angelPin}
              onChange={(event) => setAngelPin(event.target.value)}
              margin="normal"
              required
              helperText="Your Angel One PIN"
            />
            <TextField
              fullWidth
              label="Angel One TOTP Secret (optional)"
              value={angelTotpSecret}
              onChange={(event) => setAngelTotpSecret(event.target.value)}
              margin="normal"
              helperText="Your TOTP secret for 2FA"
            />
            <TextField
              fullWidth
              label="Angel One API Key (optional)"
              value={angelApiKey}
              onChange={(event) => setAngelApiKey(event.target.value)}
              margin="normal"
              helperText="Your Angel One API Key"
            />
            <Button
              fullWidth
              type="submit"
              variant="contained"
              disabled={isSubmitting}
              sx={{
                mt: 3,
                py: 1.4,
                fontWeight: 700,
                bgcolor: '#26a69a',
                '&:hover': {
                  bgcolor: '#1f8b81',
                },
              }}
            >
              {isSubmitting ? <CircularProgress size={22} sx={{ color: '#fff' }} /> : 'Register'}
            </Button>
          </Box>

          <Box sx={{ mt: 3, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              Already have an account?{' '}
              <Link
                component="button"
                variant="body2"
                onClick={() => navigate('/login')}
                sx={{ color: '#26a69a', fontWeight: 600 }}
              >
                Login
              </Link>
            </Typography>
          </Box>
        </Paper>
      </Container>
    </Box>
  )
}

export default RegisterPage
