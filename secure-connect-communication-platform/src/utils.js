function asyncHandler(handler) {
  return (request, response, next) => {
    Promise.resolve(handler(request, response, next)).catch(next);
  };
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

module.exports = { asyncHandler, cleanString, publicUser };
