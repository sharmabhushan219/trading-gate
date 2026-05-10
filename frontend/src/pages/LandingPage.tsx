import { Box, Button, Container, Paper, Typography } from '@mui/material';
import { useNavigate } from 'react-router-dom';

const LandingPage = () => {
  const navigate = useNavigate();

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
            textAlign: 'center',
          }}
        >
          <Typography variant="overline" sx={{ letterSpacing: 3, color: '#26a69a' }}>
            Trade Gate
          </Typography>
          <Typography variant="h4" fontWeight={800} sx={{ mt: 1, mb: 2 }}>
            Welcome
          </Typography>
          <Typography color="text.secondary" sx={{ mb: 4 }}>
            Access your portfolio, track stocks, and manage your investments.
          </Typography>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Button
              fullWidth
              variant="contained"
              onClick={() => navigate('/login')}
              sx={{
                py: 1.5,
                fontWeight: 700,
                bgcolor: '#26a69a',
                '&:hover': {
                  bgcolor: '#1f8b81',
                },
              }}
            >
              Login
            </Button>
            <Button
              fullWidth
              variant="outlined"
              onClick={() => navigate('/register')}
              sx={{
                py: 1.5,
                fontWeight: 700,
                color: '#26a69a',
                borderColor: '#26a69a',
                '&:hover': {
                  borderColor: '#1f8b81',
                  bgcolor: 'rgba(38,166,154,0.05)',
                },
              }}
            >
              Register
            </Button>
          </Box>
        </Paper>
      </Container>
    </Box>
  );
};

export default LandingPage;
