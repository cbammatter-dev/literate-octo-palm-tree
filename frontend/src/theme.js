import { createTheme } from '@mui/material/styles';

const blue = '#1a73e8';
const blueHover = '#174ea6';
const line = '#dadce0';
const muted = '#70757a';
const text = '#3c4043';

const theme = createTheme({
  cssVariables: true,
  palette: {
    mode: 'light',
    primary: {
      main: blue,
      dark: blueHover,
      light: '#8ab4f8',
      contrastText: '#fff',
    },
    secondary: {
      main: '#5f6368',
      contrastText: '#fff',
    },
    background: {
      default: '#fff',
      paper: '#fff',
    },
    success: { main: '#137333' },
    warning: { main: '#b06000' },
    error: { main: '#c5221f' },
    info: { main: blue },
    divider: line,
    text: {
      primary: text,
      secondary: muted,
    },
  },
  typography: {
    fontFamily: 'Inter, system-ui, sans-serif',
    h1: { fontSize: '1.5rem', fontWeight: 400, color: text },
    h2: { fontSize: '1.125rem', fontWeight: 500, color: text },
    h3: { fontSize: '1rem', fontWeight: 500, color: text },
    button: { textTransform: 'none', fontWeight: 500 },
  },
  shape: { borderRadius: 12 },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundImage: 'none',
          backgroundColor: '#fff',
          margin: 0,
          minHeight: '100%',
          height: '100%',
        },
        html: { height: '100%' },
        '#root': { height: '100%' },
      },
    },
    MuiAppBar: {
      defaultProps: { elevation: 0, color: 'transparent' },
      styleOverrides: {
        root: { backgroundImage: 'none' },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          border: `1px solid ${line}`,
          borderRadius: 12,
        },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 999,
          height: 36,
          padding: '0 16px',
          fontWeight: 500,
          fontSize: 14,
        },
        containedPrimary: {
          backgroundColor: blue,
          boxShadow: 'none',
          '&:hover': { backgroundColor: blueHover },
        },
        outlined: {
          borderColor: line,
          color: text,
          '&:hover': { backgroundColor: '#f8f9fa', borderColor: line },
        },
        outlinedError: {
          color: '#c5221f',
          borderColor: '#f6aea9',
          backgroundColor: '#fce8e6',
          '&:hover': { backgroundColor: '#f9d3d0', borderColor: '#f6aea9' },
        },
      },
    },
    MuiTextField: {
      defaultProps: { size: 'small', fullWidth: true },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: '#fff',
          borderRadius: 8,
          '&.Mui-focused': {
            backgroundColor: '#fff',
          },
          '& input:-webkit-autofill, & input:-webkit-autofill:hover, & input:-webkit-autofill:focus':
            {
              WebkitTextFillColor: text,
              caretColor: text,
              transition: 'background-color 99999s ease-out 0s',
              boxShadow: '0 0 0 1000px #fff inset',
            },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 600, borderRadius: 999 },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: { minHeight: 48, fontWeight: 500 },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { borderRadius: 12 },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 12,
          boxShadow: '0 24px 38px 3px rgba(0,0,0,.14)',
        },
      },
    },
    MuiSwitch: {
      styleOverrides: {
        switchBase: {
          '&.Mui-checked': { color: blue },
        },
      },
    },
  },
});

export default theme;
