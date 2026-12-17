const crypto = require('crypto');
const express = require('express');
const { asyncHandler, cleanString } = require('../utils');

function validateNote(body) {
  const title = cleanString(body.title);
  const content = cleanString(body.content);

  if (!title || title.length > 120) {
    return { error: 'Title is required and cannot exceed 120 characters.' };
  }
  if (!content || content.length > 5000) {
    return { error: 'Content is required and cannot exceed 5000 characters.' };
  }

  return { title, content };
}

function createNoteRoutes({ database, activityBus, authenticate }) {
  const router = express.Router();
  router.use(authenticate);

  router.get(
    '/',
    asyncHandler(async (request, response) => {
      const data = await database.read();
      const notes = data.notes
        .filter((note) => note.ownerId === request.user.id)
        .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
      response.json({ notes });
    }),
  );

  router.get(
    '/:id',
    asyncHandler(async (request, response) => {
      const data = await database.read();
      const note = data.notes.find(
        (candidate) => candidate.id === request.params.id && candidate.ownerId === request.user.id,
      );

      if (!note) return response.status(404).json({ message: 'Note not found.' });
      return response.json({ note });
    }),
  );

  router.post(
    '/',
    asyncHandler(async (request, response) => {
      const values = validateNote(request.body);
      if (values.error) return response.status(400).json({ message: values.error });

      const now = new Date().toISOString();
      const note = {
        id: crypto.randomUUID(),
        ownerId: request.user.id,
        title: values.title,
        content: values.content,
        createdAt: now,
        updatedAt: now,
      };

      await database.mutate((data) => data.notes.push(note));
      activityBus.emit('note:created', {
        username: request.user.username,
        noteId: note.id,
      });
      return response.status(201).json({ message: 'Note created.', note });
    }),
  );

  router.put(
    '/:id',
    asyncHandler(async (request, response) => {
      const values = validateNote(request.body);
      if (values.error) return response.status(400).json({ message: values.error });

      const note = await database.mutate((data) => {
        const existing = data.notes.find(
          (candidate) => candidate.id === request.params.id && candidate.ownerId === request.user.id,
        );
        if (!existing) return null;

        existing.title = values.title;
        existing.content = values.content;
        existing.updatedAt = new Date().toISOString();
        return existing;
      });

      if (!note) return response.status(404).json({ message: 'Note not found.' });
      return response.json({ message: 'Note updated.', note });
    }),
  );

  router.delete(
    '/:id',
    asyncHandler(async (request, response) => {
      const removed = await database.mutate((data) => {
        const index = data.notes.findIndex(
          (candidate) => candidate.id === request.params.id && candidate.ownerId === request.user.id,
        );
        if (index === -1) return false;
        data.notes.splice(index, 1);
        return true;
      });

      if (!removed) return response.status(404).json({ message: 'Note not found.' });
      return response.json({ message: 'Note deleted.' });
    }),
  );

  return router;
}

module.exports = { createNoteRoutes };
