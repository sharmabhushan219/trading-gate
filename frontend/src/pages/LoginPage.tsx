import { useState, type FormEvent } from 'react'
import axios from 'axios'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  Link,
  Paper,
  TextField,
  Typography,
} from '@mui/material'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'

const LoginPage = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const { login, status } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const redirectTarget = typeof location.state?.from === 'string' ? location.state.from : '/portfolio'

  if (status === 'authenticated') {
    return <Navigate to={redirectTarget} replace />
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage('')
    setIsSubmitting(true)

    try {
      await login(username.trim(), password.trim())
      navigate(redirectTarget, { replace: true })
    } catch (error) {
      if (axios.isAxiosError(error)) {
        setErrorMessage(error.response?.data?.message ?? 'Login failed. Please try again.')
      } else {
        setErrorMessage('Login failed. Please try again.')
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
            Dashboard Login
          </Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>
            Sign in to access the trading dashboard, chart view, and journal.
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
              label="Password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              margin="normal"
              autoComplete="current-password"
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
              {isSubmitting ? <CircularProgress size={22} sx={{ color: '#fff' }} /> : 'Log In'}
            </Button>
            <Box sx={{ mt: 2, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                Don't have an account?{' '}
                <Link
                  component="button"
                  onClick={() => navigate('/register')}
                  sx={{ color: '#26a69a', fontWeight: 600, '&:hover': { color: '#1f8b81' } }}
                >
                  Register
                </Link>
              </Typography>
            </Box>
          </Box>
        </Paper>
      </Container>
    </Box>
  )
}

export default LoginPage
