import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import tls from 'node:tls';
import { expect } from 'chai';
import sinon from 'sinon';
import { createStream, type LogstashStream, type LogstashStreamOptions } from '../index.js';
import { getTimestamp, redactLog, IGNORED_KEYS } from '../utils.js';
import { formatMessage } from '../utils.js';

class MockSocket extends EventEmitter {
  public unrefCalled = false;
  public destroyCalled = false;
  public encoding: string | null = null;
  public host: string | null = null;
  public port: number | null = null;
  public content = '';
  public keepAlive = false;
  public keepAliveDelay: number | null = null;
  public readyState = '';
  public keepAlive = false;

  public connect(port: number, host: string, callback?: () => void) {
    this.host = host;
    this.port = port;
    // Resolve the connection promise and emit the event like a real socket.
    setTimeout(() => {
      this.emit('connect');
      if (typeof callback === 'function') callback();
    }, 10);
  }

  public unref() {
    this.unrefCalled = true;
  }

  public destroy() {
    this.destroyCalled = true;
  }

  public setEncoding(encoding: string) {
    this.encoding = encoding;
  }

  public setKeepAlive(enable: boolean, initialDelay: number) {
    this.keepAlive = enable;
    this.keepAliveDelay = initialDelay;
  }

  public write(data: string) {
    this.content += data;
    return true;
  }

  public dispatchEvent(event: string) {
    this.emit(event);
  }
}

describe('Security Features', () => {
  let sandbox: sinon.SinonSandbox;
  let stream: LogstashStream;
  let sendStub: sinon.SinonStub;

  beforeEach(() => {
    sandbox = sinon.createSandbox();
    stream = createStream();
    sendStub = sandbox.stub(stream, 'send');
  });

  afterEach(() => {
    sandbox.restore();
  });

  describe('Log Redaction', () => {
    it('should redact sensitive keys (password, token, secret)', () => {
      const rec = {
        msg: 'test message',
        password: 'secret123',
        token: 'abc123',
        secret: 'hidden',
        level: 30,
        time: new Date()
      };
      
      const redacted = redactLog(rec);
      expect(redacted.password).to.equal('[REDACTED]');
      expect(redacted.token).to.equal('[REDACTED]');
      expect(redacted.secret).to.equal('[REDACTED]');
      expect(redacted.msg).to.equal('test message'); // msg should not be redacted
    });

    it('should preserve non-sensitive keys', () => {
      const rec = {
        user: 'alice',
        level: 30,
        time: new Date(),
        customField: 'value'
      };
      
      const redacted = redactLog(rec);
      expect(redacted.user).to.equal('alice');
      expect(redacted.customField).to.equal('value');
      expect(redacted.level).to.equal(30);
    });

    it('should handle nested objects', () => {
      const rec = {
        msg: 'test',
        password: 'secret',
        nested: {
          token: 'nestedToken',
          other: 'value'
        }
      };
      
      const redacted = redactLog(rec);
      expect(redacted.password).to.equal('[REDACTED]');
      expect(redacted.nested.token).to.equal('[REDACTED]');
      expect(redacted.nested.other).to.equal('value');
      expect(redacted.msg).to.equal('test');
    });

    it('should not affect non-string values', () => {
      const rec = {
        password: 12345, // not a string
        token: null,
        secret: undefined,
        msg: 'test'
      };
      
      const redacted = redactLog(rec);
      // These should remain unchanged since they're not strings
      expect(redacted.password).to.equal(12345);
      expect(redacted.token).to.be.null;
      expect(redacted.secret).to.be.undefined;
      expect(redacted.msg).to.equal('test');
    });
  });

  describe('formatMessage with Redaction', () => {
    it('should format message with redacted data', () => {
      const rec = {
        msg: 'User login with password secret123',
        password: 'secret123',
        level: 30,
        time: new Date()
      };
      
      const result = formatMessage(rec, ['test'], 'test-host/test-app', 123);
      
      expect(result.message).to.equal('User login with password [REDACTED]');
      expect(result.level).to.equal('info');
      expect(result.password).to.equal('[REDACTED]'); // password should be in the output too
    });
  });
});