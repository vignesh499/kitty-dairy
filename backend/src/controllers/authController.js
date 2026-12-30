const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const User = require('../models/User');

// Generate JWT Token
const generateToken = (id) => {
  if (!process.env.JWT_SECRET) {
    throw new Error('Server auth configuration is missing (JWT_SECRET).');
  }
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '30d',
  });
};

// @desc    Register a new user
// @route   POST /api/auth/signup
// @access  Public
const signup = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: errors.array()[0]?.msg || 'Invalid input.',
      errors: errors.array(),
    });
  }

  const { name, email, password } = req.body;

  try {
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }

    const user = await User.create({ name, email, password });
    const token = generateToken(user._id);

    res.status(201).json({
      success: true,
      message: 'Account created successfully!',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        preferences: user.preferences,
        hasPin: false,
      },
    });
  } catch (error) {
    console.error('Signup error:', error);
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }
    if (error.name === 'ValidationError') {
      const msg = Object.values(error.errors || {})[0]?.message || 'Validation failed.';
      return res.status(400).json({ success: false, message: msg });
    }
    res.status(500).json({ success: false, message: 'Server error. Please try again.' });
  }
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: errors.array()[0]?.msg || 'Invalid input.',
      errors: errors.array(),
    });
  }

  const { email, password } = req.body;

  try {
    const user = await User.findOne({ email }).select('+password +pin');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const token = generateToken(user._id);

    res.json({
      success: true,
      message: 'Welcome back, Kitty! 💖',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        preferences: user.preferences,
        hasPin: !!user.pin,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Server error. Please try again.' });
  }
};

// @desc    Get current user profile
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('+pin');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    res.json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        preferences: user.preferences,
        hasPin: !!user.pin,
      },
    });
  } catch (error) {
    console.error('GetMe error:', error);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// @desc    Update user preferences
// @route   PUT /api/auth/preferences
// @access  Private
const updatePreferences = async (req, res) => {
  try {
    const incoming = req.body.preferences || req.body || {};
    const allowedKeys = [
      'theme',
      'backgroundType',
      'backgroundColor',
      'backgroundGradient',
      'backgroundImage',
      'fontFamily',
      'fontSize',
    ];

    const update = {};
    for (const key of allowedKeys) {
      if (incoming[key] !== undefined) {
        if (key === 'fontSize') {
          const size = Number(incoming[key]);
          if (Number.isFinite(size)) {
            update[`preferences.${key}`] = Math.min(48, Math.max(12, size));
          }
        } else {
          update[`preferences.${key}`] = incoming[key];
        }
      }
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: update },
      { returnDocument: 'after', runValidators: true }
    );
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    res.json({
      success: true,
      message: 'Preferences saved!',
      preferences: user.preferences,
    });
  } catch (error) {
    console.error('Preferences update error:', error);
    if (error.name === 'ValidationError') {
      const msg = Object.values(error.errors || {})[0]?.message || 'Invalid preferences.';
      return res.status(400).json({ success: false, message: msg });
    }
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// @desc    Set or update PIN
// @route   PUT /api/auth/pin
// @access  Private
const setPin = async (req, res) => {
  try {
    const { pin } = req.body;
    if (!pin || pin.length !== 4 || !/^\d{4}$/.test(pin)) {
      return res.status(400).json({ success: false, message: 'PIN must be exactly 4 digits.' });
    }
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    user.pin = pin;
    await user.save();
    res.json({ success: true, message: 'PIN set successfully!' });
  } catch (error) {
    console.error('Set PIN error:', error);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// @desc    Verify PIN
// @route   POST /api/auth/verify-pin
// @access  Private
const verifyPin = async (req, res) => {
  try {
    const { pin } = req.body;
    const user = await User.findById(req.user.id).select('+pin');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    if (!user.pin) {
      return res.status(400).json({ success: false, message: 'No PIN set.' });
    }
    const isValid = await user.comparePin(pin);
    if (!isValid) {
      return res.status(401).json({ success: false, message: 'Incorrect PIN.' });
    }
    res.json({ success: true, message: 'PIN verified!' });
  } catch (error) {
    console.error('Verify PIN error:', error);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

module.exports = { signup, login, getMe, updatePreferences, setPin, verifyPin };
