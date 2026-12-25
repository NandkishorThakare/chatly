import { Contact } from '../models/Contact.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { publicUser } from '../utils/publicUser.js';

export const listContacts = asyncHandler(async (req, res) => {
  const contacts = await Contact.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .populate({
      path: 'contactId',
      select: 'fullName username profilePicture bio status lastSeen settings.privacy accountStatus',
    })
    .lean();

  const users = contacts
    .filter((c) => c.contactId && c.contactId.accountStatus === 'active')
    .map((c) => publicUser(c.contactId));

  res.json({ contacts: users });
});

export const addContact = asyncHandler(async (req, res) => {
  const { contactId } = req.valid.body;
  const me = req.user;

  if (String(contactId) === String(me._id)) throw new ApiError(400, 'You cannot add yourself as a contact');
  const target = await User.findById(contactId).select('fullName username profilePicture bio status lastSeen settings.privacy blocked accountStatus');
  if (!target || target.accountStatus !== 'active') throw new ApiError(404, 'User not found');
  if ((me.blocked || []).some((id) => String(id) === String(target._id))) {
    throw new ApiError(400, 'Unblock this user before adding them as a contact');
  }
  if ((target.blocked || []).some((id) => String(id) === String(me._id))) {
    throw new ApiError(403, 'You cannot add this user as a contact');
  }

  const existing = await Contact.findOne({ userId: me._id, contactId: target._id });
  if (existing) {
    return res.json({ message: 'This user is already in your contacts', contact: publicUser(target) });
  }
  await Contact.create({ userId: me._id, contactId: target._id });
  res.status(201).json({ message: 'Contact added successfully', contact: publicUser(target) });
});

export const removeContact = asyncHandler(async (req, res) => {
  const { contactId } = req.valid.params;
  const result = await Contact.deleteOne({ userId: req.user._id, contactId });
  if (result.deletedCount === 0) throw new ApiError(404, 'Contact not found');
  res.json({ message: 'Contact removed' });
});
