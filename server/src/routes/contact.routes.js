import { Router } from 'express';
import * as contacts from '../controllers/contact.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { addContactSchema, contactParamSchema } from '../validation/schemas.js';

const router = Router();
router.use(requireAuth);

router.get('/', contacts.listContacts);
router.post('/', validate(addContactSchema), contacts.addContact);
router.delete('/:contactId', validate(contactParamSchema), contacts.removeContact);

export default router;
