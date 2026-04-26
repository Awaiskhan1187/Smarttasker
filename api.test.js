// tests/api.test.js
const request = require('supertest');
const app = require('../server');

// ─── Mock mongoose so no real DB is needed in CI ────────────────────────────
jest.mock('mongoose', () => {
  const actual = jest.requireActual('mongoose');
  return {
    ...actual,
    connect: jest.fn().mockResolvedValue(true),
    connection: { readyState: 1 },
  };
});

// ─── Mock models ─────────────────────────────────────────────────────────────
jest.mock('../models/User', () => {
  const mockUser = {
    _id: 'user123',
    name: 'Test User',
    email: 'test@example.com',
    role: 'member',
    matchPassword: jest.fn(),
    save: jest.fn(),
  };

  const UserMock = jest.fn().mockImplementation(() => mockUser);
  UserMock.findOne = jest.fn();
  UserMock.findById = jest.fn();
  UserMock.findByIdAndUpdate = jest.fn();
  UserMock.create = jest.fn();
  return UserMock;
});

jest.mock('../models/Task', () => {
  const TaskMock = jest.fn().mockImplementation(() => ({
    _id: 'task123',
    title: 'Test Task',
    status: 'todo',
    owner: 'user123',
    attachments: [],
    save: jest.fn(),
    deleteOne: jest.fn(),
  }));
  TaskMock.find = jest.fn();
  TaskMock.findById = jest.fn();
  TaskMock.create = jest.fn();
  TaskMock.findByIdAndUpdate = jest.fn();
  return TaskMock;
});

jest.mock('../models/Team', () => {
  const TeamMock = jest.fn().mockImplementation(() => ({
    _id: 'team123',
    name: 'Test Team',
    owner: 'user123',
    members: [],
    save: jest.fn(),
    deleteOne: jest.fn(),
  }));
  TeamMock.find = jest.fn();
  TeamMock.findById = jest.fn();
  TeamMock.create = jest.fn();
  return TeamMock;
});

const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Task = require('../models/Task');
const Team = require('../models/Team');

const validToken = jwt.sign({ id: 'user123' }, 'smarttasker_secret');
const authHeader = { Authorization: `Bearer ${validToken}` };

const mockUser = {
  _id: 'user123',
  name: 'Test User',
  email: 'test@example.com',
  role: 'member',
};

// ─── Health check ─────────────────────────────────────────────────────────────
describe('GET /api/health', () => {
  test('returns 200 with status ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

// ─── Auth Routes ──────────────────────────────────────────────────────────────
describe('POST /api/auth/register', () => {
  test('registers a new user successfully', async () => {
    User.findOne.mockResolvedValue(null);
    User.create.mockResolvedValue({ ...mockUser, _id: 'user123' });

    const res = await request(app).post('/api/auth/register').send({
      name: 'Test User',
      email: 'test@example.com',
      password: 'password123',
    });

    expect(res.statusCode).toBe(201);
    expect(res.body).toHaveProperty('token');
    expect(res.body.email).toBe('test@example.com');
  });

  test('returns 400 if email already exists', async () => {
    User.findOne.mockResolvedValue(mockUser);

    const res = await request(app).post('/api/auth/register').send({
      name: 'Test User',
      email: 'test@example.com',
      password: 'password123',
    });

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/already registered/i);
  });

  test('returns 400 if fields are missing', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'x@x.com' });
    expect(res.statusCode).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  test('logs in with correct credentials', async () => {
    const userWithPwd = { ...mockUser, matchPassword: jest.fn().mockResolvedValue(true) };
    User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(userWithPwd) });

    const res = await request(app).post('/api/auth/login').send({
      email: 'test@example.com',
      password: 'password123',
    });

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('token');
  });

  test('returns 401 for wrong password', async () => {
    const userWithPwd = { ...mockUser, matchPassword: jest.fn().mockResolvedValue(false) };
    User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(userWithPwd) });

    const res = await request(app).post('/api/auth/login').send({
      email: 'test@example.com',
      password: 'wrongpassword',
    });

    expect(res.statusCode).toBe(401);
  });

  test('returns 400 if email or password missing', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'a@a.com' });
    expect(res.statusCode).toBe(400);
  });
});

// ─── Tasks Routes ─────────────────────────────────────────────────────────────
describe('GET /api/tasks', () => {
  test('returns 401 without auth', async () => {
    const res = await request(app).get('/api/tasks');
    expect(res.statusCode).toBe(401);
  });

  test('returns tasks for authenticated user', async () => {
    User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue(mockUser) });
    Task.find.mockReturnValue({
      populate: jest.fn().mockReturnThis(),
      sort: jest.fn().mockResolvedValue([{ _id: 'task1', title: 'Task 1' }]),
    });

    const res = await request(app).get('/api/tasks').set(authHeader);
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });
});

describe('POST /api/tasks', () => {
  test('creates a task for authenticated user', async () => {
    User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue(mockUser) });
    Task.create.mockResolvedValue({ _id: 'task123', title: 'New Task', status: 'todo', owner: 'user123' });

    const res = await request(app).post('/api/tasks').set(authHeader).send({ title: 'New Task' });
    expect(res.statusCode).toBe(201);
    expect(res.body.title).toBe('New Task');
  });
});

describe('DELETE /api/tasks/:id', () => {
  test('deletes task owned by user', async () => {
    User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue(mockUser) });
    Task.findById.mockResolvedValue({
      _id: 'task123',
      owner: 'user123',
      deleteOne: jest.fn().mockResolvedValue(true),
    });

    const res = await request(app).delete('/api/tasks/task123').set(authHeader);
    expect(res.statusCode).toBe(200);
    expect(res.body.message).toMatch(/deleted/i);
  });
});

// ─── Teams Routes ─────────────────────────────────────────────────────────────
describe('POST /api/teams', () => {
  test('creates a team', async () => {
    User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue(mockUser) });
    User.findByIdAndUpdate.mockResolvedValue(mockUser);
    Team.create.mockResolvedValue({ _id: 'team123', name: 'Dev Team', owner: 'user123', members: [] });

    const res = await request(app)
      .post('/api/teams')
      .set(authHeader)
      .send({ name: 'Dev Team', description: 'Developers' });

    expect(res.statusCode).toBe(201);
    expect(res.body.name).toBe('Dev Team');
  });
});

describe('GET /api/teams', () => {
  test('returns teams for authenticated user', async () => {
    User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue(mockUser) });
    Team.find.mockReturnValue({
      populate: jest.fn().mockReturnThis(),
      populate: jest.fn().mockResolvedValue([{ _id: 'team123', name: 'Dev Team' }]),
    });

    const res = await request(app).get('/api/teams').set(authHeader);
    expect(res.statusCode).toBe(200);
  });
});