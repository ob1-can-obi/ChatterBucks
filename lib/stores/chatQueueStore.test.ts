import { useChatQueueStore } from './chatQueueStore';
import type { QueuedMessage } from './chatQueueStore';

const makeMsg = (overrides: Partial<QueuedMessage> = {}): QueuedMessage => ({
  id: 'msg-1',
  groupId: 'group-1',
  body: 'hello',
  attachmentIds: [],
  queuedAt: '2026-07-15T00:00:00Z',
  ...overrides,
});

beforeEach(() => {
  useChatQueueStore.setState({ queue: [] });
});

describe('chatQueueStore', () => {
  it('Test 1: initial state has queue: []', () => {
    expect(useChatQueueStore.getState().queue).toEqual([]);
  });

  it('Test 2: enqueue appends a message to the queue', () => {
    const msg = makeMsg();
    useChatQueueStore.getState().enqueue(msg);
    expect(useChatQueueStore.getState().queue).toHaveLength(1);
    expect(useChatQueueStore.getState().queue[0]).toEqual(msg);
  });

  it('Test 3: enqueue twice with same id adds both (no de-dup)', () => {
    const msg = makeMsg({ id: 'dup-id' });
    useChatQueueStore.getState().enqueue(msg);
    useChatQueueStore.getState().enqueue(msg);
    expect(useChatQueueStore.getState().queue).toHaveLength(2);
  });

  it('Test 4: dequeue removes matching entry; non-matching id is a no-op', () => {
    const msg1 = makeMsg({ id: 'a' });
    const msg2 = makeMsg({ id: 'b' });
    useChatQueueStore.getState().enqueue(msg1);
    useChatQueueStore.getState().enqueue(msg2);
    useChatQueueStore.getState().dequeue('a');
    expect(useChatQueueStore.getState().queue).toHaveLength(1);
    expect(useChatQueueStore.getState().queue[0].id).toBe('b');
    // Non-matching id is a no-op
    useChatQueueStore.getState().dequeue('nonexistent');
    expect(useChatQueueStore.getState().queue).toHaveLength(1);
  });

  it('Test 5: clearGroup removes all entries for groupId, preserves others', () => {
    useChatQueueStore.getState().enqueue(makeMsg({ id: '1', groupId: 'g-a' }));
    useChatQueueStore.getState().enqueue(makeMsg({ id: '2', groupId: 'g-a' }));
    useChatQueueStore.getState().enqueue(makeMsg({ id: '3', groupId: 'g-b' }));
    useChatQueueStore.getState().clearGroup('g-a');
    const remaining = useChatQueueStore.getState().queue;
    expect(remaining).toHaveLength(1);
    expect(remaining[0].groupId).toBe('g-b');
  });

  it('Test 6: state is preserved across selector calls (Zustand memoization sanity)', () => {
    const msg = makeMsg({ id: 'stable' });
    useChatQueueStore.getState().enqueue(msg);
    // Calling getState() twice should return the same queue reference
    const queue1 = useChatQueueStore.getState().queue;
    const queue2 = useChatQueueStore.getState().queue;
    expect(queue1).toBe(queue2);
  });
});
