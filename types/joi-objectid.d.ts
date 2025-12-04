declare module 'joi-objectid' {
  import Joi from 'joi';
  function joiObjectId(joi: typeof Joi): (value: any, helpers: any) => any;
  namespace joiObjectId {}
  export = joiObjectId;
}
