import { queryKeys } from '@/lib/hooks/queryKeys';

describe('lib/hooks/queryKeys', () => {
  it('groups() returns [chatterbucks, groups]', () => {
    expect(queryKeys.groups()).toEqual(['chatterbucks', 'groups']);
  });

  it('group(id) is a strict superset of groups() (prefix match)', () => {
    const groupsKey = queryKeys.groups();
    const groupKey = queryKeys.group('abc-123');
    // group(id) must start with the same prefix that groups() produces so TanStack Query's
    // prefix-match semantics let a `invalidateQueries({ queryKey: groups() })` also invalidate
    // every specific group(id) that was cached.
    expect(groupKey.slice(0, groupsKey.length)).toEqual(Array.from(groupsKey));
    expect(groupKey).toEqual(['chatterbucks', 'groups', 'abc-123']);
  });

  it('groupMembers(id) returns [chatterbucks, groupMembers, id]', () => {
    expect(queryKeys.groupMembers('g1')).toEqual(['chatterbucks', 'groupMembers', 'g1']);
  });

  it('profile() returns [chatterbucks, profile]', () => {
    expect(queryKeys.profile()).toEqual(['chatterbucks', 'profile']);
  });

  it('two calls to groups() return deeply-equal arrays (deterministic)', () => {
    expect(queryKeys.groups()).toEqual(queryKeys.groups());
  });

  it('group(id1) and group(id2) do NOT match (different scopes)', () => {
    expect(queryKeys.group('id1')).not.toEqual(queryKeys.group('id2'));
  });

  it('all is the root prefix used by every other key', () => {
    // Sanity — every named factory must include queryKeys.all as its leading elements
    expect(queryKeys.groups().slice(0, queryKeys.all.length)).toEqual(Array.from(queryKeys.all));
    expect(queryKeys.groupMembers('g').slice(0, queryKeys.all.length)).toEqual(
      Array.from(queryKeys.all),
    );
    expect(queryKeys.profile().slice(0, queryKeys.all.length)).toEqual(Array.from(queryKeys.all));
  });

  // Bug fix: chat-gray-after-member-join — currentGroupMember queryKey must be user-scoped
  it('currentGroupMember(groupId, userId) returns [chatterbucks, currentGroupMember, groupId, userId]', () => {
    expect(queryKeys.currentGroupMember('g1', 'user-alice')).toEqual([
      'chatterbucks',
      'currentGroupMember',
      'g1',
      'user-alice',
    ]);
  });

  it('currentGroupMember keys for different users are NOT equal (cross-user cache isolation)', () => {
    const keyA = queryKeys.currentGroupMember('g1', 'user-alice');
    const keyB = queryKeys.currentGroupMember('g1', 'user-bob');
    expect(keyA).not.toEqual(keyB);
  });

  it('currentGroupMember uses empty string when userId is null (prevents undefined in key)', () => {
    expect(queryKeys.currentGroupMember('g1', null)).toEqual([
      'chatterbucks',
      'currentGroupMember',
      'g1',
      '',
    ]);
  });
});
