import { env, createExecutionContext, waitOnExecutionContext, SELF } from 'cloudflare:test';
import { describe, it, expect } from 'vitest';
import worker from '../src';

describe('VLESS Worker', () => {
	describe('HTTP requests', () => {
		it('returns HTML page for normal HTTP requests', async () => {
			const request = new Request('http://example.com');
			const ctx = createExecutionContext({
				env: { ...env, VLESS_UUID: 'test-uuid-1234' }
			});
			const response = await worker.fetch(request, ctx.env, ctx);
			await waitOnExecutionContext(ctx);

			const text = await response.text();
			expect(text).toContain('<h1>Hello World</h1>');
			expect(response.headers.get('Content-Type')).toBe('text/html');
		});
	});

	describe('UUID configuration', () => {
		it('works with custom UUID from environment variable', async () => {
			const customUUID = '8ad7add4-a335-4744-9918-a7676998e30b';
			const request = new Request('http://example.com');
			const ctx = createExecutionContext({
				env: { ...env, VLESS_UUID: customUUID }
			});

			const response = await worker.fetch(request, ctx.env, ctx);
			await waitOnExecutionContext(ctx);

			expect(response.status).toBe(200);
		});

		it('uses default UUID when env.VLESS_UUID is not set', async () => {
			const request = new Request('http://example.com');
			const ctx = createExecutionContext({
				env: { ...env }
			});

			const response = await worker.fetch(request, ctx.env, ctx);
			await waitOnExecutionContext(ctx);

			expect(response.status).toBe(200);
		});
	});

	describe('Error handling', () => {
		it('handles undefined env gracefully', async () => {
			const request = new Request('http://example.com');

			// Call with undefined env
			const response = await worker.fetch(request, undefined, {});

			const text = await response.text();
			expect(text).toContain('<h1>Hello World</h1>');
		});
	});
});
