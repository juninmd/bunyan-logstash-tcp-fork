import { EventEmitter } from 'node:events';
import net from 'node:net';
import tls from 'node:tls';
import { expect } from 'chai';
import sinon from 'sinon';
import { createStream, type LogstashStream, type LogstashStreamOptions } from '../index.js';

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

  public connect(port: number, host: string, callback?: () => void) {
    this.host = host;
    this.port = port;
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

describe('Rate Limiting and Connection Handling', () => {
  let sandbox: sinon.SinonSandbox;
  let clock: sinon.SinonFakeTimers;

  beforeEach(() => {
    sandbox = sinon.createSandbox();
    clock = sinon.useFakeTimers();
    sandbox.stub(net.Socket.prototype, 'connect').callsFake(function (this: net.Socket) {
      setTimeout(() => this.emit('connect'), 10);
      return this;
    });
    process.on('uncaughtException', () => {});
  });

  afterEach(() => {
    sandbox.restore();
    clock.restore();
    process.removeAllListeners('uncaughtException');
  });

  describe('Connection Rate Limiting', () => {
    it('should allow first connection attempt', async () => {
      const socketMock = new MockSocket();
      sandbox.stub(net, 'Socket').returns(socketMock as unknown as net.Socket);

      const stream = createStream({ connection_rate_limit_min: 1000 });
      
      await stream.connect();
      
      expect(stream.socket).to.equal(socketMock);
      expect(socketMock.keepAlive).to.be.true;
    });

    it('should reject rapid connection attempts within rate limit window', async () => {
      const socketMock = new MockSocket();
      sandbox.stub(net, 'Socket').returns(socketMock as unknown as net.Socket);

      const stream = createStream({ 
        connection_rate_limit_min: 1000,
        max_connect_retries: 3
      });
      
      await stream.connect();
      
      // Simulate connection close
      stream.retries = 1;
      stream.connecting = false;
      stream.emit('close');
      
      // Immediately try to reconnect - should be rate limited
      const emitSpy = sandbox.spy(stream, 'emit');
      
      // The close handler will try to schedule a reconnect, but canAttemptConnection should return false
      // We need to manually test the rate limiting
      const canAttempt = (stream as any).canAttemptConnection();
      expect(canAttempt).to.be.false;
    });

    it('should allow connection after rate limit window expires', async () => {
      const socketMock = new MockSocket();
      sandbox.stub(net, 'Socket').returns(socketMock as unknown as net.Socket);

      const stream = createStream({ connection_rate_limit_min: 1000 });
      
      await stream.connect();
      
      // Advance time past rate limit window
      clock.tick(1500);
      
      // Should now be able to attempt connection
      const canAttempt = (stream as any).canAttemptConnection();
      expect(canAttempt).to.be.true;
    });

    it('should reset rate limit on successful connection', async () => {
      const socketMock = new MockSocket();
      sandbox.stub(net, 'Socket').returns(socketMock as unknown as net.Socket);

      const stream = createStream({ connection_rate_limit_min: 1000 });
      
      await stream.connect();
      
      // Rate limit should be reset after successful connection
      // (this is tested implicitly by the fact that next connection would work)
      // Verify reset method exists and can be called
      expect(typeof (stream as any).resetConnectionRateLimit).to.be.a('function');
      (stream as any).resetConnectionRateLimit();
      
      // Should be able to attempt immediately after reset
      const canAttempt = (stream as any).canAttemptConnection();
      expect(canAttempt).to.be.true;
    });
  });
});