import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), cacheDashboard: vi.fn(), readDashboard: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { from: mocks.from, rpc: mocks.rpc } }));
vi.mock('./storage', () => ({ cacheDashboard: mocks.cacheDashboard, readDashboard: mocks.readDashboard }));
import { getDashboard } from './api';

const student = { id: 'student', auth_user_id: 'user', class_id: 'class', display_name: 'نور', avatar: 'owl' };

function query(data: unknown) {
  const result = { data, error: null };
  const builder = {
    select: vi.fn(), eq: vi.fn(), order: vi.fn(), limit: vi.fn(), lte: vi.fn(),
    single: vi.fn().mockResolvedValue(result),
    then: (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve),
  };
  for (const method of [builder.select, builder.eq, builder.order, builder.limit, builder.lte]) method.mockReturnValue(builder);
  return builder;
}

function difficultPages() {
  const range = vi.fn();
  const builder = { order: vi.fn(), range };
  builder.order.mockReturnValue(builder);
  mocks.rpc.mockImplementation((name: string) => name === 'student_difficult_words'
    ? builder : Promise.resolve({ data: [{ strict_arabic: false }], error: null }));
  return builder;
}

describe('student dashboard difficult-word pagination', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('navigator', { onLine: true });
    mocks.from.mockImplementation((table: string) => query(table === 'students' ? student : []));
    mocks.cacheDashboard.mockResolvedValue(undefined);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reads 1001 difficult words across ordered pages before caching the complete dashboard', async () => {
    const builder = difficultPages();
    const firstPage = Array.from({ length: 1000 }, (_, index) => ({ assignment_id: 'assignment', word_id: `word-${index}` }));
    builder.range.mockResolvedValueOnce({ data: firstPage, error: null })
      .mockResolvedValueOnce({ data: [{ assignment_id: 'assignment', word_id: 'word-1000' }], error: null });
    const dashboard = await getDashboard('user');
    expect(dashboard.difficultWords).toHaveLength(1001);
    expect(builder.range.mock.calls).toEqual([[0, 999], [1000, 1999]]);
    expect(builder.order.mock.calls).toEqual([['assignment_id'], ['word_id'], ['assignment_id'], ['word_id']]);
    expect(mocks.cacheDashboard).toHaveBeenCalledExactlyOnceWith('user', dashboard);
  });

  it('rejects a later page failure without returning or caching partial results', async () => {
    const builder = difficultPages();
    const failure = new Error('Connection lost');
    builder.range.mockResolvedValueOnce({ data: Array.from({ length: 1000 }, (_, index) => ({ assignment_id: 'assignment', word_id: String(index) })), error: null })
      .mockResolvedValueOnce({ data: null, error: failure });
    await expect(getDashboard('user')).rejects.toBe(failure);
    expect(mocks.cacheDashboard).not.toHaveBeenCalled();
    expect(mocks.readDashboard).not.toHaveBeenCalled();
  });

  it('finishes an empty selection after its first page', async () => {
    const builder = difficultPages();
    builder.range.mockResolvedValueOnce({ data: [], error: null });
    expect((await getDashboard('user')).difficultWords).toEqual([]);
    expect(builder.range).toHaveBeenCalledOnce();
  });
});
