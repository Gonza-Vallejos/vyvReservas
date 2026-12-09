const { findMaybePaginated, mapResult } = require("../utils/pagination");
const { Empresa, Usuario } = require("../models");

class EmpresaService {
  async getAll(pagination = null) {
    const empresas = await findMaybePaginated(Empresa, {
      where: { eliminado: "no" },
      order: [["id", "ASC"]],
      attributes: { exclude: ["eliminado"] },
      include: [
        {
          model: Usuario,
          through: { attributes: [] },
          where: { perfil_id: 5, eliminado: "no" },
          required: false,
          attributes: ["id", "nombre", "apellido", "email", "usuario", "telefono", "perfil_id"]
        }
      ]
    }, pagination);
    return mapResult(empresas, (emp) => {
      const json = emp.toJSON();
      const dueno = json.Usuarios?.[0] || null;
      return {
        ...json,
        dueno,
        id_dueno: dueno?.id || null
      };
    });
  }

  async getById(id) {
    const empresa = await Empresa.findOne({
      where: { id, eliminado: "no" },
      attributes: { exclude: ["eliminado"] }
    });
    return empresa;
  }

  async create(empresaData) {
    const creada = await Empresa.create(empresaData, {
      fields: ["nombre", "direccion", "cuit", "telefono", "email", "localidad_id"],
    });
    return this.getById(creada.id);
  }

  async update(id, updateData) {
    const [rowsUpdated] = await Empresa.update(updateData, {
      where: { id, eliminado: "no" },
      fields: ["nombre", "direccion", "telefono", "email", "localidad_id"]
    });
    return rowsUpdated > 0;
  }

  async delete(id) {
    const [rowsUpdated] = await Empresa.update(
      { eliminado: "si" },
      { where: { id } }
    );
    return rowsUpdated > 0;
  }
}

module.exports = new EmpresaService();
