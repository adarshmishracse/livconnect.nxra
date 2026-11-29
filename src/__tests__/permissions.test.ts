import {
  canManageMembers,
  canCollectPayments,
  canViewReports,
  canManageShifts,
  canManageSeats,
  canCheckinMembers,
  can,
  isAtLeast,
  isAdmin,
  isStaff,
} from '../utils/permissions';

describe('permissions', () => {
  describe('canManageMembers', () => {
    it('allows librarian', () => expect(canManageMembers('librarian')).toBe(true));
    it('allows library_admin', () => expect(canManageMembers('library_admin')).toBe(true));
    it('allows library_owner', () => expect(canManageMembers('library_owner')).toBe(true));
    it('allows branch_manager', () => expect(canManageMembers('branch_manager')).toBe(true));
    it('denies member', () => expect(canManageMembers('member')).toBe(false));
    it('denies staff', () => expect(canManageMembers('staff')).toBe(false));
    it('denies null', () => expect(canManageMembers(null)).toBe(false));
  });

  describe('canCollectPayments', () => {
    it('allows librarian', () => expect(canCollectPayments('librarian')).toBe(true));
    it('allows staff', () => expect(canCollectPayments('staff')).toBe(true));
    it('allows library_owner', () => expect(canCollectPayments('library_owner')).toBe(true));
    it('denies member', () => expect(canCollectPayments('member')).toBe(false));
    it('denies null', () => expect(canCollectPayments(null)).toBe(false));
  });

  describe('canViewReports', () => {
    it('allows library_owner', () => expect(canViewReports('library_owner')).toBe(true));
    it('allows branch_manager', () => expect(canViewReports('branch_manager')).toBe(true));
    it('allows librarian', () => expect(canViewReports('librarian')).toBe(true));
    it('denies staff', () => expect(canViewReports('staff')).toBe(false));
    it('denies member', () => expect(canViewReports('member')).toBe(false));
  });

  describe('canManageShifts', () => {
    it('allows library_owner', () => expect(canManageShifts('library_owner')).toBe(true));
    it('allows library_admin', () => expect(canManageShifts('library_admin')).toBe(true));
    it('allows branch_manager', () => expect(canManageShifts('branch_manager')).toBe(true));
    it('denies librarian', () => expect(canManageShifts('librarian')).toBe(false));
    it('denies staff', () => expect(canManageShifts('staff')).toBe(false));
    it('denies member', () => expect(canManageShifts('member')).toBe(false));
  });

  describe('canCheckinMembers', () => {
    it('allows librarian', () => expect(canCheckinMembers('librarian')).toBe(true));
    it('allows staff', () => expect(canCheckinMembers('staff')).toBe(true));
    it('denies member', () => expect(canCheckinMembers('member')).toBe(false));
  });

  describe('isAtLeast', () => {
    it('librarian >= staff', () => expect(isAtLeast('librarian', 'staff')).toBe(true));
    it('staff not >= librarian', () => expect(isAtLeast('staff', 'librarian')).toBe(false));
    it('library_owner >= library_admin', () => expect(isAtLeast('library_owner', 'library_admin')).toBe(true));
    it('member not >= staff', () => expect(isAtLeast('member', 'staff')).toBe(false));
  });

  describe('isAdmin', () => {
    it('library_owner is admin', () => expect(isAdmin('library_owner')).toBe(true));
    it('library_admin is admin', () => expect(isAdmin('library_admin')).toBe(true));
    it('branch_manager is not admin', () => expect(isAdmin('branch_manager')).toBe(false));
    it('librarian is not admin', () => expect(isAdmin('librarian')).toBe(false));
  });

  describe('isStaff', () => {
    it('librarian is staff', () => expect(isStaff('librarian')).toBe(true));
    it('staff is staff', () => expect(isStaff('staff')).toBe(true));
    it('member is not staff', () => expect(isStaff('member')).toBe(false));
    it('null is not staff', () => expect(isStaff(null)).toBe(false));
  });
});
