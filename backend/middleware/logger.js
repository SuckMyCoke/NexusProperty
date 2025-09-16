const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m'
};

const getStatusColor = (status) => {
  if (status >= 200 && status < 300) return colors.green;
  if (status >= 300 && status < 400) return colors.yellow;
  if (status >= 400 && status < 500) return colors.red;
  if (status >= 500) return colors.magenta;
  return colors.white;
};

const getMethodColor = (method) => {
  const methodColors = {
    GET: colors.green,
    POST: colors.blue,
    PUT: colors.yellow,
    DELETE: colors.red,
    PATCH: colors.cyan
  };
  return methodColors[method] || colors.white;
};

const logger = (req, res, next) => {
  const start = Date.now();
  const timestamp = new Date().toISOString();
  
  // Log request
  const methodColor = getMethodColor(req.method);
  const userInfo = req.user ? `[User: ${req.user.username}]` : '[Anonymous]';
  
  console.log(
    `${colors.dim}${timestamp}${colors.reset} ` +
    `${methodColor}${req.method}${colors.reset} ` +
    `${colors.cyan}${req.url}${colors.reset} ` +
    `${colors.dim}${userInfo}${colors.reset}`
  );
  
  // Capture the original res.end function
  const originalEnd = res.end;
  
  res.end = function(...args) {
    const duration = Date.now() - start;
    const statusColor = getStatusColor(res.statusCode);
    
    // Log response
    console.log(
      `${colors.dim}${new Date().toISOString()}${colors.reset} ` +
      `${methodColor}${req.method}${colors.reset} ` +
      `${colors.cyan}${req.url}${colors.reset} ` +
      `${statusColor}${res.statusCode}${colors.reset} ` +
      `${colors.dim}${duration}ms${colors.reset}`
    );
    
    // Log errors for 4xx and 5xx responses
    if (res.statusCode >= 400 && args[0]) {
      try {
        const errorData = JSON.parse(args[0]);
        if (errorData.error || errorData.message) {
          console.error(
            `${colors.red}Error:${colors.reset} ${errorData.error || errorData.message}`
          );
        }
      } catch (e) {
        // Not JSON, ignore
      }
    }
    
    // Call the original function
    originalEnd.apply(this, args);
  };
  
  next();
};

module.exports = logger;