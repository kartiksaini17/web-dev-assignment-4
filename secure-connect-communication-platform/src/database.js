const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');

const EMPTY_DATABASE = Object.freeze({ users: [], notes: [], messages: [] });

class JsonDatabase {
  constructor(filePath) {
    this.filePath = filePath;
    this.writeQueue = Promise.resolve();
  }

  async init() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });

    try {
      await fs.access(this.filePath);
    } catch {
      await this.write({ ...EMPTY_DATABASE });
    }
  }

  async read() {
    await this.initIfNeeded();
    const contents = await fs.readFile(this.filePath, 'utf8');
    const data = JSON.parse(contents);

    return {
      users: Array.isArray(data.users) ? data.users : [],
      notes: Array.isArray(data.notes) ? data.notes : [],
      messages: Array.isArray(data.messages) ? data.messages : [],
    };
  }

  async mutate(mutator) {
    const operation = this.writeQueue.then(async () => {
      const data = await this.read();
      const result = await mutator(data);
      await this.write(data);
      return result;
    });

    this.writeQueue = operation.catch(() => undefined);
    return operation;
  }

  async write(data) {
    const temporaryPath = `${this.filePath}.${process.pid}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(temporaryPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    await fs.rename(temporaryPath, this.filePath);
  }

  async initIfNeeded() {
    try {
      await fs.access(this.filePath);
    } catch {
      await this.init();
    }
  }
}

module.exports = { JsonDatabase };
